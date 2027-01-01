-- =============================================================================
-- 0036: Finances (administrators only)
-- -----------------------------------------------------------------------------
-- finance_entries: every cent in and out, one row per movement, in whole cents.
--   * Stripe rows: one per Stripe balance transaction, written only by the
--     server, and never changed or deleted by anyone afterwards.
--   * Hand-entered rows: written by administrators. They can be edited or
--     voided, never deleted, and every change is kept in finance_history.
--
-- Profit = sum(amount_cents - fee_cents) over income, refunds, chargebacks,
-- Stripe fees and expenses. Transfers to the bank are kept but never counted.
--
-- Only the admin role can read any of it. Editors and contributors get nothing,
-- whatever the website does, because the rules are enforced here.
--
-- Additive. Nothing existing is changed.
-- =============================================================================

begin;

-- --- Expense categories --------------------------------------------------------
create table if not exists public.finance_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (name = btrim(name) and length(name) between 1 and 60),
  sort_order  int  not null default 100,
  created_at  timestamptz not null default now(),
  -- Stripe's fees are recorded from Stripe, so they can't also be an expense.
  constraint finance_categories_not_stripe_fees check (name !~* 'stripe|payment processing|card processing')
);
create unique index if not exists finance_categories_name_idx on public.finance_categories (lower(name));

insert into public.finance_categories (name, sort_order)
select v.name, v.sort_order
  from (values
    ('Printing', 1), ('Postage and mailing', 2), ('Journalists and contributors', 3),
    ('Hosting and software', 4), ('Marketing', 5), ('Equipment', 6), ('Office', 7),
    ('Legal and accounting', 8), ('Other', 999)
  ) as v (name, sort_order)
 -- Only the first time, so running this again can't undo a rename.
 where not exists (select 1 from public.finance_categories);

-- --- Repeating expenses ----------------------------------------------------------
create table if not exists public.finance_recurring (
  id              uuid primary key default gen_random_uuid(),
  amount_cents    bigint not null check (amount_cents between 1 and 100000000000),
  category_id     uuid not null references public.finance_categories (id),
  counterparty    text not null check (length(btrim(counterparty)) between 1 and 200),
  description     text check (length(description) <= 1000),
  payment_method  text not null check (payment_method in ('check', 'cash', 'card', 'bank_transfer', 'other')),
  repeats         text not null check (repeats in ('monthly', 'yearly')),
  starts_on       date not null check (starts_on >= date '2000-01-01'),
  -- The last day it can be charged. Null while it is still running.
  ends_on         date,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  constraint finance_recurring_not_stripe_fees check (
    counterparty !~* '^\s*stripe\y' and coalesce(description, '') !~* 'stripe.*fee|fee.*stripe'
  )
);

-- --- The ledger --------------------------------------------------------------------
create table if not exists public.finance_entries (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in
                    ('income', 'refund', 'chargeback', 'stripe_fee', 'expense', 'transfer', 'unknown')),
  -- stripe: from Stripe. manual: the Finances page. ads_page: the Advertising
  -- page. recurring: added by a repeating expense.
  origin          text not null check (origin in ('stripe', 'manual', 'ads_page', 'recurring')),

  -- The day the money moved, in Central Time. Every total goes by this.
  occurred_on     date not null check (occurred_on >= date '2000-01-01'),
  -- The exact moment, when Stripe told us.
  occurred_at     timestamptz,

  -- Money in is positive, money out is negative, before Stripe's fee.
  amount_cents    bigint not null check (abs(amount_cents) <= 100000000000),
  -- Stripe's fee on this movement. Negative when Stripe gives a fee back.
  fee_cents       bigint not null default 0,
  net_cents       bigint generated always as (amount_cents - fee_cents) stored,

  source          text check (source in
                    ('print_subscription', 'site_ad', 'print_ad', 'bundle', 'sponsorship', 'other')),
  category_id     uuid references public.finance_categories (id),
  -- Who paid us, or who we paid.
  counterparty    text check (length(counterparty) <= 200),
  description     text check (length(description) <= 1000),
  payment_method  text check (payment_method in ('check', 'cash', 'card', 'bank_transfer', 'other', 'stripe')),
  receipt_path    text check (receipt_path ~ '^[0-9a-f-]{36}\.(jpg|png|pdf)$'),

  -- Unique, so a Stripe payment can be recorded only once however it arrives.
  stripe_balance_transaction_id text unique,
  -- The charge, refund, dispute or payout itself.
  stripe_object_id   text,
  stripe_charge_id   text,
  stripe_customer_id text,
  customer_email     text,
  -- A refund or chargeback points at the payment it came from.
  original_entry_id  uuid references public.finance_entries (id),

  recurring_id    uuid references public.finance_recurring (id),
  -- Which occurrence this is. Stays put if the date is corrected.
  recurring_for   date,

  voided_at       timestamptz,
  voided_by       uuid,
  void_reason     text check (length(void_reason) <= 500),
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  search_text     text generated always as (lower(
                    coalesce(counterparty, '') || ' ' || coalesce(customer_email, '') || ' ' ||
                    coalesce(description, '') || ' ' || coalesce(stripe_object_id, '') || ' ' ||
                    coalesce(stripe_charge_id, '') || ' ' || coalesce(stripe_balance_transaction_id, '') || ' ' ||
                    (abs(amount_cents) / 100)::text || '.' || lpad((abs(amount_cents) % 100)::text, 2, '0')
                  )) stored,

  unique (recurring_id, recurring_for),
  constraint finance_entries_stripe_id check ((origin = 'stripe') = (stripe_balance_transaction_id is not null)),
  constraint finance_entries_by_hand check (
    origin = 'stripe' or (
      fee_cents = 0 and payment_method is not null and payment_method <> 'stripe'
      and length(btrim(coalesce(counterparty, ''))) > 0
      and ((kind = 'income' and amount_cents > 0) or (kind = 'expense' and amount_cents < 0))
    )
  ),
  constraint finance_entries_expense_is_ours check (kind <> 'expense' or origin <> 'stripe'),
  constraint finance_entries_category check ((kind = 'expense') = (category_id is not null)),
  constraint finance_entries_source check (kind <> 'income' or source is not null),
  constraint finance_entries_recurring check ((origin = 'recurring') = (recurring_id is not null and recurring_for is not null)),
  constraint finance_entries_void check ((voided_at is null) = (void_reason is null)),
  constraint finance_entries_not_stripe_fees check (
    kind <> 'expense'
    or (counterparty !~* '^\s*stripe\y' and coalesce(description, '') !~* 'stripe.*fee|fee.*stripe')
  )
);

comment on table public.finance_entries is
  'The Journal''s money in and out, in whole cents. Administrators only. Stripe rows never change; others are edited or voided, never deleted.';

create index if not exists finance_entries_date_idx on public.finance_entries (occurred_on desc, created_at desc, id);
create index if not exists finance_entries_charge_idx on public.finance_entries (stripe_charge_id);
create index if not exists finance_entries_original_idx on public.finance_entries (original_entry_id);

-- --- History of changes -----------------------------------------------------------
create table if not exists public.finance_history (
  id          bigint generated always as identity primary key,
  entry_id    uuid not null references public.finance_entries (id),
  action      text not null check (action in ('added', 'edited', 'voided')),
  changed_by  uuid,
  changed_at  timestamptz not null default now(),
  before      jsonb,
  after       jsonb not null
);
create index if not exists finance_history_entry_idx on public.finance_history (entry_id, id);

-- --- Stripe events already handled ---------------------------------------------------
create table if not exists public.finance_stripe_events (
  event_id      text primary key,
  type          text not null,
  processed_at  timestamptz not null default now()
);

-- --- Rules every change goes through, whoever makes it -------------------------------
create or replace function public.finance_entries_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Finance records are never deleted. Void it instead.';
  end if;

  if tg_op = 'UPDATE' then
    if old.origin = 'stripe' then
      raise exception 'Stripe records cannot be changed.';
    end if;
    if old.voided_at is not null then
      raise exception 'A voided record cannot be changed.';
    end if;
    -- These say what the record is and where it came from.
    if (new.id, new.kind, new.origin, new.recurring_id, new.recurring_for, new.created_by, new.created_at)
       is distinct from
       (old.id, old.kind, old.origin, old.recurring_id, old.recurring_for, old.created_by, old.created_at) then
      raise exception 'That part of a finance record cannot be changed.';
    end if;
    if new.voided_at is not null then
      new.voided_at := now();
      new.voided_by := auth.uid();
    end if;
    new.updated_at := now();
  end if;

  if new.origin <> 'stripe' and new.occurred_on > (now() at time zone 'America/Chicago')::date then
    raise exception 'The date cannot be in the future.';
  end if;
  return new;
end;
$$;

drop trigger if exists finance_entries_guard on public.finance_entries;
create trigger finance_entries_guard
  before insert or update or delete on public.finance_entries
  for each row execute function public.finance_entries_guard();

create or replace function public.finance_entries_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Left out because they only repeat or time-stamp the rest.
  noise text[] := array['search_text', 'net_cents', 'updated_at'];
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - noise = to_jsonb(old) - noise then
    return null;
  end if;
  insert into finance_history (entry_id, action, changed_by, before, after)
  values (
    new.id,
    case when tg_op = 'INSERT' then 'added' when new.voided_at is not null then 'voided' else 'edited' end,
    auth.uid(),
    case when tg_op = 'UPDATE' then to_jsonb(old) - noise end,
    to_jsonb(new) - noise
  );
  return null;
end;
$$;
revoke all on function public.finance_entries_log() from public, anon, authenticated;

drop trigger if exists finance_entries_log on public.finance_entries;
create trigger finance_entries_log
  after insert or update on public.finance_entries
  for each row when (new.origin <> 'stripe')
  execute function public.finance_entries_log();

-- --- Row level security: administrators only -------------------------------------------
alter table public.finance_entries       enable row level security;
alter table public.finance_categories    enable row level security;
alter table public.finance_recurring     enable row level security;
alter table public.finance_history       enable row level security;
alter table public.finance_stripe_events enable row level security;

revoke all on public.finance_entries, public.finance_categories, public.finance_recurring,
              public.finance_history, public.finance_stripe_events from anon, authenticated;

drop policy if exists "finance_entries admin read" on public.finance_entries;
create policy "finance_entries admin read" on public.finance_entries
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "finance_entries admin add" on public.finance_entries;
create policy "finance_entries admin add" on public.finance_entries
  for insert to authenticated with check ((select public.is_admin()) and origin in ('manual', 'ads_page'));
drop policy if exists "finance_entries admin edit" on public.finance_entries;
create policy "finance_entries admin edit" on public.finance_entries
  for update to authenticated using ((select public.is_admin()) and origin <> 'stripe') with check ((select public.is_admin()) and origin <> 'stripe');
grant select on public.finance_entries to authenticated;
grant insert (id, kind, origin, occurred_on, amount_cents, source, category_id, counterparty, description, payment_method, receipt_path)
  on public.finance_entries to authenticated;
grant update (occurred_on, amount_cents, source, category_id, counterparty, description, payment_method, receipt_path, voided_at, void_reason)
  on public.finance_entries to authenticated;

drop policy if exists "finance_categories admin" on public.finance_categories;
create policy "finance_categories admin" on public.finance_categories
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert (name), update (name) on public.finance_categories to authenticated;

drop policy if exists "finance_recurring admin" on public.finance_recurring;
create policy "finance_recurring admin" on public.finance_recurring
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert (id, amount_cents, category_id, counterparty, description, payment_method, repeats, starts_on),
      update (ends_on) on public.finance_recurring to authenticated;

drop policy if exists "finance_history admin read" on public.finance_history;
create policy "finance_history admin read" on public.finance_history
  for select to authenticated using ((select public.is_admin()));
grant select on public.finance_history to authenticated;

-- The server records Stripe payments. It can add, but the guard above still
-- stops it changing or deleting anything from Stripe.
grant select, insert on public.finance_entries to service_role;
grant select on public.finance_categories, public.finance_recurring, public.finance_history to service_role;
grant select, insert on public.finance_stripe_events to service_role;
revoke truncate, delete on public.finance_entries, public.finance_history from service_role;

-- --- Adding repeating expenses as they fall due --------------------------------------
-- Safe to run any number of times: each occurrence can exist only once, and one
-- that was voided stays voided.
create or replace function public.post_recurring_expenses()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'America/Chicago')::date;
  added integer;
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Administrators only.';
  end if;
  insert into finance_entries
    (kind, origin, occurred_on, amount_cents, category_id, counterparty, description, payment_method,
     recurring_id, recurring_for, created_by)
  select 'expense', 'recurring', due.day, -r.amount_cents, r.category_id, r.counterparty, r.description,
         r.payment_method, r.id, due.day, r.created_by
    from finance_recurring r
   cross join lateral (
     -- Counted from the start date each time, so the 31st returns after a short month.
     select (r.starts_on + n * case r.repeats when 'monthly' then interval '1 month' else interval '1 year' end)::date as day
       from generate_series(0, 12 * (1 + extract(year from today)::int - extract(year from r.starts_on)::int)) as n
   ) as due
   where due.day <= least(today, coalesce(r.ends_on, today))
  on conflict (recurring_id, recurring_for) do nothing;
  get diagnostics added = row_count;
  return added;
end;
$$;
revoke all on function public.post_recurring_expenses() from public, anon;
grant execute on function public.post_recurring_expenses() to authenticated, service_role;

-- --- Totals ------------------------------------------------------------------------------
-- Added up in the database, so no row limit can quietly cut a total short.
-- Runs as the caller: anyone but an administrator gets an empty list.
create or replace function public.finance_totals(from_day date, to_day date)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select to_char(occurred_on, 'YYYY-MM') as month, kind, source, category_id,
           sum(amount_cents)::bigint as amount, sum(fee_cents)::bigint as fee, count(*)::int as entries
      from finance_entries
     where voided_at is null
       and (from_day is null or occurred_on >= from_day)
       and (to_day is null or occurred_on <= to_day)
     group by 1, 2, 3, 4
  ) t;
$$;
revoke all on function public.finance_totals(date, date) from public, anon;
grant execute on function public.finance_totals(date, date) to authenticated, service_role;

-- --- Receipts: a private bucket only administrators can add to or open ------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-receipts', 'finance-receipts', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "finance receipts admin read" on storage.objects;
create policy "finance receipts admin read" on storage.objects
  for select to authenticated using (bucket_id = 'finance-receipts' and (select public.is_admin()));
drop policy if exists "finance receipts admin add" on storage.objects;
create policy "finance receipts admin add" on storage.objects
  for insert to authenticated with check (bucket_id = 'finance-receipts' and (select public.is_admin()));

commit;

notify pgrst, 'reload schema';
