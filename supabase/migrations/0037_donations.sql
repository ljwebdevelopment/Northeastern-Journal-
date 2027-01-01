-- =============================================================================
-- 0037: Donations (donor details: administrators only)
-- -----------------------------------------------------------------------------
-- donations:         one row per donation started on /donate. It stays "pending"
--                    until Stripe's verified webhook confirms it, and is deleted
--                    after about a week if it was never paid.
-- donation_payments: one row per payment on a donation (the first and each
--                    renewal), so each gets one receipt, and failed renewals show.
--
-- The money itself is counted in finance_entries (0036) and nowhere else. This
-- adds two income sources there: donation_one_time and donation_monthly.
--
-- Run after 0036. Safe to run twice. Nothing existing is removed.
-- =============================================================================

begin;

create table if not exists public.donations (
  id                      uuid primary key default gen_random_uuid(),
  frequency               text not null check (frequency in ('one_time', 'monthly')),
  amount_cents            integer not null check (amount_cents between 100 and 500000),
  name                    text not null check (length(btrim(name)) between 1 and 120),
  email                   text not null check (email = lower(email) and length(email) between 3 and 254),
  -- Private, for the newsroom.
  message                 text check (length(message) <= 500),
  newsletter_opt_in       boolean not null default false,
  -- Proof of consent. Filled in only when the newsletter box was checked.
  consent_ip              text,
  consent_user_agent      text,

  status                  text not null default 'pending' check (status in ('pending', 'confirmed')),
  -- False for Stripe test payments, which never reach the donor list or Finances.
  livemode                boolean not null,
  stripe_customer_id      text,
  stripe_subscription_id  text unique,
  subscription_status     text,
  cancel_at_period_end    boolean not null default false,
  -- The unguessable part of the "manage or cancel" link in receipts.
  manage_token            uuid not null unique default gen_random_uuid(),
  created_at              timestamptz not null default now(),
  confirmed_at            timestamptz
);
create index if not exists donations_email_idx on public.donations (email);

create table if not exists public.donation_payments (
  -- The payment (pi_...) or, for a monthly donation, the invoice (in_...).
  stripe_payment_id  text primary key,
  donation_id        uuid not null references public.donations (id),
  status             text not null check (status in ('paid', 'failed')),
  amount_cents       integer not null check (amount_cents > 0),
  livemode           boolean not null,
  -- Central Time days. A failed renewal paid later keeps its failed_on.
  paid_on            date,
  failed_on          date,
  receipt_sent_at    timestamptz,
  created_at         timestamptz not null default now()
);
create index if not exists donation_payments_donation_idx on public.donation_payments (donation_id);

-- --- Administrators can read. Only the server writes. ---------------------------
alter table public.donations         enable row level security;
alter table public.donation_payments enable row level security;
revoke all on public.donations, public.donation_payments from anon, authenticated;

drop policy if exists "donations admin read" on public.donations;
create policy "donations admin read" on public.donations
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "donation_payments admin read" on public.donation_payments;
create policy "donation_payments admin read" on public.donation_payments
  for select to authenticated using ((select public.is_admin()));
grant select on public.donations, public.donation_payments to authenticated;
grant select, insert, update, delete on public.donations to service_role;
grant select, insert, update on public.donation_payments to service_role;

-- --- Finances: donations as an income source --------------------------------------
alter table public.finance_entries drop constraint if exists finance_entries_source_check;
alter table public.finance_entries add constraint finance_entries_source_check check (source in
  ('print_subscription', 'site_ad', 'print_ad', 'bundle', 'sponsorship',
   'donation_one_time', 'donation_monthly', 'other'));
-- Set by the server on a donation made through Stripe.
alter table public.finance_entries add column if not exists donation_id uuid references public.donations (id);
create index if not exists finance_entries_donation_idx on public.finance_entries (donation_id) where donation_id is not null;
-- Lets an administrator note a donor's email with a check or cash donation.
grant insert (customer_email), update (customer_email) on public.finance_entries to authenticated;

-- --- The donor list -------------------------------------------------------------------
-- Built from the ledger, so refunds come off, voided entries don't count, test
-- payments never appear, and checks and cash are included. One donor per email
-- address; donations entered without one are grouped by name.
-- Runs as the caller: anyone but an administrator gets an empty list.
create or replace function public.donor_list()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with money as (
    select coalesce(nullif(lower(btrim(customer_email)), ''),
                    'name:' || lower(nullif(btrim(counterparty), '')),
                    'charge:' || stripe_charge_id, id::text) as donor,
           kind, source, occurred_on, created_at, amount_cents, counterparty,
           nullif(lower(btrim(customer_email)), '') as email
      from finance_entries
     where voided_at is null
       and source in ('donation_one_time', 'donation_monthly')
       and kind in ('income', 'refund', 'chargeback')
  ), donors as (
    select donor,
           min(email) as email,
           (array_agg(counterparty order by occurred_on desc, created_at desc) filter (where kind = 'income'))[1] as name,
           sum(amount_cents)::bigint as total_cents,
           max(occurred_on) filter (where kind = 'income') as last_on,
           bool_or(source = 'donation_monthly') as ever_monthly
      from money
     group by donor
  ), details as (
    select d.*,
           (select case when bool_or(g.subscription_status in ('past_due', 'unpaid')) then 'problem'
                        when bool_or(g.subscription_status in ('active', 'trialing')) then 'active'
                        when count(*) > 0 then 'ended' end
              from donations g
             where g.email = d.email and g.livemode and g.status = 'confirmed' and g.frequency = 'monthly') as monthly,
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'on', (g.created_at at time zone 'America/Chicago')::date, 'text', g.message) order by g.created_at desc), '[]'::jsonb)
              from donations g
             where g.email = d.email and g.livemode and g.status = 'confirmed' and g.message is not null) as messages
      from donors d
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.last_on desc nulls last, x.donor), '[]'::jsonb) from details x;
$$;
revoke all on function public.donor_list() from public, anon;
grant execute on function public.donor_list() to authenticated;

-- --- Nightly: forget donations that were started but never paid --------------------------
create or replace function public.forget_unpaid_donations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  delete from donations d
   where d.status = 'pending'
     and d.created_at < now() - interval '7 days'
     -- Money arrived for this one, so its confirmation is only late.
     and not exists (select 1 from finance_entries e where e.donation_id = d.id)
     and not exists (select 1 from donation_payments p where p.donation_id = d.id);
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.forget_unpaid_donations() from public, anon, authenticated;
grant execute on function public.forget_unpaid_donations() to service_role;

commit;

notify pgrst, 'reload schema';
