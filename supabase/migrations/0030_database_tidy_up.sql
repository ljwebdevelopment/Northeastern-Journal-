-- =============================================================================
-- 0030: Database tidy-up (Supabase advisor findings)
-- -----------------------------------------------------------------------------
-- None of this changes what anyone can see or do. It clears the advisor list
-- so real warnings stand out.
--
-- 1. touch_updated_at gets a fixed search_path (advisor: mutable search_path).
-- 2. Trigger-only functions can no longer be called directly through the API.
--    Triggers still fire: Postgres doesn't check EXECUTE when a trigger runs.
--    The permission helpers used inside security rules (is_staff, can_write,
--    auth_role, ...) keep their grants: the rules need them.
-- 3. Nine security rules call auth.uid() once per query instead of once per
--    row, via (select auth.uid()). Same rules, same results.
-- 4. Indexes on the 22 foreign-key columns that had none.
--
-- Deliberately left alone:
--   * letters_public (security-definer view): it shows approved letters only,
--     without the writer's email. Making it security-invoker would mean
--     opening the letters table itself to the public, which is worse.
--   * rate_limits has RLS on and no policies: intended, only the server
--     touches it (see 0028).
--   * "Multiple permissive policies": merging rules is a bigger change than
--     the small speed-up is worth at this size.
-- =============================================================================

-- 1 ---------------------------------------------------------------------------
alter function public.touch_updated_at() set search_path = '';

-- 2 ---------------------------------------------------------------------------
revoke execute on function public.assign_issue_number()        from public, anon, authenticated;
revoke execute on function public.enforce_publish_permission() from public, anon, authenticated;
revoke execute on function public.handle_new_user()            from public, anon, authenticated;
revoke execute on function public.link_profile_to_author()     from public, anon, authenticated;
revoke execute on function public.protect_profile_privileges() from public, anon, authenticated;
revoke execute on function public.prune_autosave_revisions()   from public, anon, authenticated;
revoke execute on function public.touch_updated_at()           from public, anon, authenticated;

-- 3 ---------------------------------------------------------------------------
alter policy "revisions readable" on public.article_revisions
  using (is_staff() or exists (
    select 1 from public.articles a
     where a.id = article_revisions.article_id and a.created_by = (select auth.uid())));

alter policy "articles contributor delete own draft" on public.articles
  using (auth_role() = 'contributor'::user_role
         and created_by = (select auth.uid())
         and status = 'draft'::article_status);

alter policy "articles contributor update byline" on public.articles
  using (auth_role() = 'contributor'::user_role
         and status = any (array['draft','in_review','archived']::article_status[])
         and is_article_collaborator(id))
  with check (auth_role() = 'contributor'::user_role
         and status = any (array['draft','in_review','archived']::article_status[])
         and (created_by = (select auth.uid())
              or (author_id is not null and author_id = my_author_id())
              or exists (select 1 from public.article_coauthors c
                          where c.article_id = articles.id and c.author_id = my_author_id())));

alter policy "articles contributor update own" on public.articles
  using (auth_role() = 'contributor'::user_role
         and created_by = (select auth.uid())
         and status = any (array['draft','in_review','archived']::article_status[]))
  with check (auth_role() = 'contributor'::user_role
         and created_by = (select auth.uid())
         and status = any (array['draft','in_review','archived']::article_status[]));

alter policy "authors edit own byline" on public.authors
  using (id = (select p.author_id from public.profiles p where p.id = (select auth.uid())))
  with check (id = (select p.author_id from public.profiles p where p.id = (select auth.uid())));

alter policy "editorial notes readable" on public.editorial_notes
  using (is_staff() or exists (
    select 1 from public.articles a
     where a.id = editorial_notes.article_id and a.created_by = (select auth.uid())));

alter policy "editorial notes writable" on public.editorial_notes
  with check (can_write() and (is_staff() or exists (
    select 1 from public.articles a
     where a.id = editorial_notes.article_id and a.created_by = (select auth.uid()))));

alter policy "own profile readable" on public.profiles
  using (id = (select auth.uid()) or is_staff());

alter policy "own profile updatable" on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 4 ---------------------------------------------------------------------------
create index if not exists admin_allowlist_invited_by_idx on public.admin_allowlist (invited_by);
create index if not exists article_revisions_created_by_idx on public.article_revisions (created_by);
create index if not exists article_tags_tag_id_idx on public.article_tags (tag_id);
create index if not exists articles_created_by_idx on public.articles (created_by);
create index if not exists articles_updated_by_idx on public.articles (updated_by);
create index if not exists books_author_id_idx on public.books (author_id);
create index if not exists books_created_by_idx on public.books (created_by);
create index if not exists conversations_created_by_idx on public.conversations (created_by);
create index if not exists editorial_notes_author_id_idx on public.editorial_notes (author_id);
create index if not exists email_sends_article_id_idx on public.email_sends (article_id);
create index if not exists email_sends_newsletter_issue_id_idx on public.email_sends (newsletter_issue_id);
create index if not exists email_sends_sent_by_idx on public.email_sends (sent_by);
create index if not exists letters_moderated_by_idx on public.letters (moderated_by);
create index if not exists media_uploaded_by_idx on public.media (uploaded_by);
create index if not exists newsletter_issues_created_by_idx on public.newsletter_issues (created_by);
create index if not exists newsletter_issues_lead_article_id_idx on public.newsletter_issues (lead_article_id);
create index if not exists newsletter_issues_sent_by_idx on public.newsletter_issues (sent_by);
create index if not exists profiles_author_id_idx on public.profiles (author_id);
create index if not exists settings_updated_by_idx on public.settings (updated_by);
create index if not exists videos_category_id_idx on public.videos (category_id);
create index if not exists videos_created_by_idx on public.videos (created_by);
create index if not exists week_items_created_by_idx on public.week_items (created_by);
