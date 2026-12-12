-- =============================================================================
-- 0021 — An editor-set "Updated" time on articles
-- -----------------------------------------------------------------------------
-- `updated_at` can't serve as the "Updated" line readers see: the touch
-- trigger moves it on every save, including a typo fix, and on every view
-- and like count increment. This is the time an editor deliberately marks a
-- story as updated. It shows under the byline when set and nowhere when null.
--
-- Stored in UTC like every other timestamp; the site shows it in Central time.
--
-- Additive. Existing rows stay null, so no article starts showing an update.
-- =============================================================================

alter table public.articles
  add column if not exists display_updated_at timestamptz;

comment on column public.articles.display_updated_at is
  'Editor-set "Updated" time shown to readers under the byline. Null hides it.';
