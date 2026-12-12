-- =============================================================================
-- 0022 — Content type on articles: News, Opinion, or From <organization>
-- -----------------------------------------------------------------------------
-- Readers see a label on every story telling reporting apart from opinion and
-- from press releases or other submitted material.
--
--   content_type    'news' | 'opinion' | 'press'. Null means "not set yet":
--                   the site then derives a default from the section and
--                   byline (src/lib/content/content-type.ts), so nothing goes
--                   unlabelled before the backfill runs.
--   content_source  For 'press': the organization, shown as "From <source>".
--                   Null falls back to the byline name.
--
-- Additive. Fill existing rows with scripts/backfill-content-type.mjs.
-- =============================================================================

alter table public.articles
  add column if not exists content_type text,
  add column if not exists content_source text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'articles_content_type_check'
  ) then
    alter table public.articles
      add constraint articles_content_type_check
      check (content_type is null or content_type in ('news', 'opinion', 'press'));
  end if;
end $$;

comment on column public.articles.content_type is
  'Reader-facing label: news, opinion or press. Null = derive from section and byline.';
comment on column public.articles.content_source is
  'Organization for press material, shown as "From <source>". Null = byline name.';
