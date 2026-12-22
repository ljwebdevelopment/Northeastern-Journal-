-- =============================================================================
-- 0032 — Guest writers
-- -----------------------------------------------------------------------------
-- Credit for an outside writer whose work we republish. Stored on the article,
-- not in `authors`, so a guest gets no profile page or staff listing. When
-- guest_name is set it replaces the author everywhere and author_id is null.
-- All three are optional; existing articles are untouched. Safe to re-run.
-- =============================================================================

alter table public.articles
  add column if not exists guest_name   text,
  add column if not exists guest_url    text
    check (guest_url ~* '^https?://'),
  add column if not exists guest_credit text;
