-- =============================================================================
-- 0031: Print subscribers
-- -----------------------------------------------------------------------------
-- One row per Stripe subscription to the monthly print edition. Written only
-- by the server (the Stripe webhook, using the service-role key); read by
-- administrators on /admin/print-subscribers and its CSV export.
--
-- Card details never come here: Stripe holds them. What we keep is what we
-- need to mail the paper: name, email, US mailing address, and whether the
-- subscription is still paid up.
--
-- Additive: one new table. Nothing existing is changed.
-- =============================================================================

create table if not exists public.print_subscribers (
  id                      uuid primary key default gen_random_uuid(),

  stripe_customer_id      text not null,
  stripe_subscription_id  text not null unique,

  name                    text not null,
  email                   text not null,

  -- US mailing address (checkout accepts US addresses only).
  address_line1           text not null,
  address_line2           text,
  city                    text not null,
  state                   text not null,
  postal_code             text not null,
  country                 text not null default 'US',

  -- Stripe's subscription status, copied by the webhook:
  -- active / trialing / past_due / unpaid / canceled / incomplete / ...
  status                  text not null default 'active',
  -- True when the reader has cancelled but has paid through current_period_end.
  cancel_at_period_end    boolean not null default false,
  current_period_end      timestamptz,
  canceled_at             timestamptz,

  -- First day of the month of the first issue they get (e.g. 2027-03-01).
  first_issue             date not null,

  sunday_letter_opt_in    boolean not null default false,

  -- Unguessable key in the "manage your subscription" link we email them.
  manage_token            uuid not null default gen_random_uuid() unique,

  -- Set once the "you're subscribed" email has gone out, so a webhook
  -- delivered twice never sends it twice.
  confirmation_sent_at    timestamptz,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

comment on table public.print_subscribers is
  'Print edition subscribers, synced from Stripe by the webhook. Admin-only.';

create index if not exists print_subscribers_status_idx on public.print_subscribers (status);
create index if not exists print_subscribers_customer_idx on public.print_subscribers (stripe_customer_id);

drop trigger if exists print_subscribers_touch on public.print_subscribers;
create trigger print_subscribers_touch
  before update on public.print_subscribers
  for each row execute function public.touch_updated_at();

-- --- Row level security ------------------------------------------------------
-- Mailing addresses are personal data: administrators only, same as the
-- newsletter list. No public access at all. The webhook writes with the
-- service-role key, which bypasses RLS.

alter table public.print_subscribers enable row level security;

drop policy if exists "print_subscribers admin read" on public.print_subscribers;
create policy "print_subscribers admin read" on public.print_subscribers
  for select to authenticated using (public.is_admin());

revoke all on public.print_subscribers from anon, authenticated;
grant select on public.print_subscribers to authenticated;
grant all on public.print_subscribers to service_role;
