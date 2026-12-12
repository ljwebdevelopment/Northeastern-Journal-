-- =============================================================================
-- 0025 — This Week in Northeastern Oklahoma
-- -----------------------------------------------------------------------------
-- Short dated items for the strip at the top of the homepage: public
-- meetings, deadlines, events. Editors add them in /admin/this-week.
--
-- An item shows through the end of its date in Oklahoma (America/Chicago)
-- and then drops off on its own: the public may read only items dated today
-- or later, Oklahoma time. Nothing deletes old rows; staff still see them.
-- =============================================================================

create table if not exists public.week_items (
  id          uuid primary key default gen_random_uuid(),
  item_date   date not null,
  text        text not null check (char_length(btrim(text)) between 1 and 140),
  url         text check (url is null or url ~ '^(https?://|/)'),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists week_items_item_date_idx on public.week_items (item_date);

drop trigger if exists week_items_touch on public.week_items;
create trigger week_items_touch before update on public.week_items
  for each row execute function public.touch_updated_at();

alter table public.week_items enable row level security;

drop policy if exists "week items: public reads upcoming" on public.week_items;
create policy "week items: public reads upcoming" on public.week_items
  for select to anon, authenticated
  using (item_date >= (now() at time zone 'America/Chicago')::date);

drop policy if exists "week items: staff manage" on public.week_items;
create policy "week items: staff manage" on public.week_items
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

grant select on public.week_items to anon;
grant select, insert, update, delete on public.week_items to authenticated;
