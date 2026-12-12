-- =============================================================================
-- 0026 — This Week: time, location, hide
-- -----------------------------------------------------------------------------
-- Optional start time and location per item, a hide switch that takes an
-- item off the homepage without deleting it, and an 80-character limit on
-- the text so items stay short on the strip.
-- =============================================================================

alter table public.week_items
  add column if not exists item_time time,
  add column if not exists location  text check (location is null or char_length(btrim(location)) between 1 and 80),
  add column if not exists is_hidden boolean not null default false;

alter table public.week_items drop constraint if exists week_items_text_check;
alter table public.week_items
  add constraint week_items_text_check check (char_length(btrim(text)) between 1 and 80);

drop policy if exists "week items: public reads upcoming" on public.week_items;
create policy "week items: public reads upcoming" on public.week_items
  for select to anon, authenticated
  using (not is_hidden and item_date >= (now() at time zone 'America/Chicago')::date);
