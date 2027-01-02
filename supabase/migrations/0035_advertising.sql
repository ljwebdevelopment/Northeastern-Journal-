-- =============================================================================
-- 0035: Advertising orders and section sponsors
-- -----------------------------------------------------------------------------
-- ad_orders: one row per ad ordered on /advertise. Written only by the server
-- (service-role key); paid orders are read and reviewed by editors on
-- /admin/advertising. Card details never come here: Stripe holds them.
--
-- ad-images: a private storage bucket for the uploaded artwork. It has no
-- access policies on purpose, so only the server can read or write it.
--
-- categories.sponsor_*: an optional sponsor line per section, off by default.
--
-- Additive. Nothing existing is changed, and nothing here is used until
-- ADS_CHECKOUT_ENABLED is on (or an editor turns a section sponsor on).
-- =============================================================================

begin;

create table if not exists public.ad_orders (
  id                      uuid primary key default gen_random_uuid(),
  -- Proves that whoever finishes an order is the browser that started it.
  checkout_token          uuid not null default gen_random_uuid(),

  placement               text not null check (placement in ('site', 'print', 'both')),
  print_size              text check (print_size in ('business_card', 'eighth', 'quarter', 'half', 'full')),
  billing                 text not null check (billing in ('monthly', 'annual')),
  -- Looked up by the server, never sent by the browser.
  amount_cents            int  not null check (amount_cents > 0),

  business_name           text not null,
  contact_name            text not null,
  email                   text not null,
  phone                   text,
  website_url             text,

  -- Paths in the private ad-images bucket. Both may name the same file.
  site_image_path         text,
  print_image_path        text,

  -- unpaid → processing (a bank payment that takes days) → paid
  payment_status          text not null default 'unpaid'
                            check (payment_status in ('unpaid', 'processing', 'paid')),
  paid_at                 timestamptz,
  stripe_customer_id      text,
  stripe_subscription_id  text unique,
  -- Copied from Stripe: active / past_due / canceled / ...
  subscription_status     text,
  cancel_at_period_end    boolean not null default false,
  current_period_end      timestamptz,

  review_status           text not null default 'pending_review'
                            check (review_status in ('pending_review', 'approved', 'rejected')),
  reviewed_by             uuid references auth.users (id) on delete set null,
  reviewed_at             timestamptz,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint ad_orders_size_matches_placement check ((placement = 'site') = (print_size is null)),
  constraint ad_orders_site_has_link check (placement = 'print' or website_url is not null)
);

comment on table public.ad_orders is
  'Ads ordered on /advertise. Written by the server and the Stripe webhook; reviewed by editors.';

create index if not exists ad_orders_queue_idx on public.ad_orders (payment_status, review_status, created_at desc);

drop trigger if exists ad_orders_touch on public.ad_orders;
create trigger ad_orders_touch
  before update on public.ad_orders
  for each row execute function public.touch_updated_at();

-- --- Row level security ------------------------------------------------------
-- Editors and administrators read orders and record their decision, and can
-- change nothing else. No public access at all.
alter table public.ad_orders enable row level security;

drop policy if exists "ad_orders staff read" on public.ad_orders;
create policy "ad_orders staff read" on public.ad_orders
  for select to authenticated using (public.is_staff());

drop policy if exists "ad_orders staff review" on public.ad_orders;
create policy "ad_orders staff review" on public.ad_orders
  for update to authenticated
  using (public.is_staff() and payment_status = 'paid')
  with check (public.is_staff() and payment_status = 'paid');

revoke all on public.ad_orders from anon, authenticated;
grant select on public.ad_orders to authenticated;
grant update (review_status, reviewed_by, reviewed_at) on public.ad_orders to authenticated;
grant all on public.ad_orders to service_role;

-- What readers may see: approved site ads that are paid up. No contact details.
create or replace view public.site_ads_public
with (security_invoker = false) as
  select id, business_name, website_url
    from public.ad_orders
   where placement in ('site', 'both')
     and site_image_path is not null
     and payment_status = 'paid'
     and review_status = 'approved'
     and subscription_status in ('active', 'trialing', 'past_due');

comment on view public.site_ads_public is
  'Approved, paid-up site ads without personal data. security_invoker = false so anon needs no grant on ad_orders.';

revoke all on public.site_ads_public from anon, authenticated;
grant select on public.site_ads_public to anon, authenticated, service_role;

-- --- Private image storage ---------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ad-images', 'ad-images', false, 20971520, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- --- Section sponsors --------------------------------------------------------
alter table public.categories
  add column if not exists sponsor_enabled boolean not null default false,
  add column if not exists sponsor_name    text,
  add column if not exists sponsor_url     text;

commit;

-- PostgREST picks up the new table and columns straight away.
notify pgrst, 'reload schema';
