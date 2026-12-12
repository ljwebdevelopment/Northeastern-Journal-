-- =============================================================================
-- 0024 — Most Read by recent reads
-- -----------------------------------------------------------------------------
-- The homepage ranked Most Read by lifetime view_count, so August essays
-- outranked this week's news forever. article_views_daily (0013) has reads
-- per day, but only newsroom staff may read it. This exposes the ranking and
-- nothing else: slugs in order, no counts, published stories only, so the
-- public site can rank by the last N days without publishing traffic figures.
--
-- Days are UTC calendar days, like the rest of the analytics.
-- =============================================================================

create or replace function public.most_read_recent(days int default 7, max_items int default 20)
returns table (slug text)
language sql
security definer
set search_path = public
stable
as $$
  select a.slug
    from public.article_views_daily v
    join public.articles a on a.id = v.article_id
   where v.day > current_date - greatest(days, 1)
     and a.status = 'published'
     and a.published_at <= now()
   group by a.id, a.slug, a.published_at
  having sum(v.views) > 0
   order by sum(v.views) desc, a.published_at desc
   limit least(greatest(max_items, 1), 50);
$$;

comment on function public.most_read_recent(int, int) is
  'Published article slugs ranked by reads over the last N UTC days. No counts are returned.';

revoke all on function public.most_read_recent(int, int) from public;
grant execute on function public.most_read_recent(int, int) to anon, authenticated;
