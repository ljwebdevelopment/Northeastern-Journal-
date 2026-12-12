-- =============================================================================
-- 0027 — Corrections
-- -----------------------------------------------------------------------------
-- A correction note on an article, shown with its date at the end of the
-- story (see /standards). Set in the article editor; the date is stamped
-- whenever the note's text changes. Spelling and style fixes don't get one.
-- =============================================================================

alter table public.articles
  add column if not exists correction_note text
    check (correction_note is null or char_length(btrim(correction_note)) between 1 and 1000),
  add column if not exists correction_at timestamptz;
