-- =============================================================================
-- 0034 — Series, and article layouts
-- -----------------------------------------------------------------------------
-- Two independent, optional features:
--
--   • series           — a named, ordered set of articles. An article belongs to
--     at most one, with a part number. Nothing about any series is seeded.
--   • articles.layout  — 'standard' (the default, and every existing article)
--     or 'two_answers': a shared intro and two answers by different authors.
--
-- For a two-answer article `two_answers` holds the structured text:
--   { "intro": html, "answers": [{ "author_id": uuid, "html": html }, …] }
-- in display order. `body_html` keeps the same words joined together, so
-- search, word counts and everything else that reads a body need no changes.
--
-- Additive only: no existing row, policy or trigger is changed. Safe to re-run.
-- =============================================================================

begin;

create table if not exists public.series (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title           text not null check (btrim(title) <> ''),
  description     text not null default '',
  cover_image_url text,
  cover_image_alt text not null default '',
  -- How many parts are planned. Null when the desk hasn't said.
  planned_parts   int  check (planned_parts between 1 and 999),
  status          text not null default 'ongoing' check (status in ('ongoing', 'complete')),
  -- Set = off the /series list and out of the editor's dropdown. Its own page
  -- and the links on its articles keep working.
  archived_at     timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

drop trigger if exists series_touch on public.series;
create trigger series_touch before update on public.series
  for each row execute function public.touch_updated_at();

-- An article in a series always has a part number, and only then. Two articles
-- may share a number (the editor warns), so this is deliberately not unique.
alter table public.articles
  add column if not exists series_id   uuid references public.series (id) on delete restrict,
  add column if not exists series_part int check (series_part between 1 and 999),
  add column if not exists layout      text not null default 'standard'
    check (layout in ('standard', 'two_answers')),
  add column if not exists two_answers jsonb;

do $$ begin
  alter table public.articles add constraint articles_series_part_together
    check ((series_id is null) = (series_part is null));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.articles add constraint articles_two_answers_present
    check (layout = 'standard' or two_answers is not null);
exception when duplicate_object then null; end $$;

create index if not exists articles_series_idx
  on public.articles (series_id, series_part) where series_id is not null;

-- Version history covers both layouts. Null on versions saved before this.
alter table public.article_revisions
  add column if not exists layout      text,
  add column if not exists two_answers jsonb;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.series enable row level security;

-- Readers only see a series once it has a published part, so the title of an
-- unannounced series can't leak.
drop policy if exists "series public read" on public.series;
create policy "series public read" on public.series
  for select to anon, authenticated
  using (exists (
    select 1 from public.articles a
     where a.series_id = series.id
       and a.status = 'published'
       and a.published_at is not null
       and a.published_at <= now()
  ));

-- Everyone who writes can pick a series for their article.
drop policy if exists "series newsroom read" on public.series;
create policy "series newsroom read" on public.series
  for select to authenticated using (public.can_write());

-- Admins and editors manage them. No delete policy: series are archived.
drop policy if exists "series staff insert" on public.series;
create policy "series staff insert" on public.series
  for insert to authenticated with check (public.is_staff());
drop policy if exists "series staff update" on public.series;
create policy "series staff update" on public.series
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

revoke all on public.series from anon, authenticated;
grant select on public.series to anon;
grant select, insert, update on public.series to authenticated;
grant all on public.series to service_role;

commit;

-- PostgREST picks up the new table and columns straight away.
notify pgrst, 'reload schema';
