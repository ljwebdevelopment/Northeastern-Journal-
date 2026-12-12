-- =============================================================================
-- 0023 — Seven sections
-- -----------------------------------------------------------------------------
-- The site had 22 sections, 11 of them empty, and the nav, footer and section
-- pages each showed a different subset. This folds them into seven:
--
--   Local News · Politics · Education · Culture · Faith · Opinion · Essays
--
-- Retired sections hand their articles, videos, reader preferences and author
-- topics to the section that replaces them, then are deleted. Old URLs keep
-- working: /category/<old> redirects in next.config.ts, and an article opened
-- under its old section redirects to its new address (article page).
--
-- Article updated_at is left alone: moving a story between sections is not
-- an edit readers or search engines should see as one.
--
-- Safe to re-run.
-- =============================================================================

begin;

-- Essays is the one new home; make sure it exists with its new description.
insert into public.categories (slug, name, description)
values ('essays', 'Essays', 'Personal essays, reflections and memoir: first-person writing on a life as it is lived.')
on conflict (slug) do update set description = excluded.description;

create temporary table section_map (old_slug text primary key, new_slug text not null) on commit drop;
insert into section_map values
  ('personal-essay',   'essays'),
  ('reflections',      'essays'),
  ('memoir',           'essays'),
  ('generations',      'essays'),
  ('editorial',        'essays'),
  ('community-voices', 'opinion'),
  ('community',        'local-news'),
  ('events',           'local-news'),
  ('national-news',    'politics'),
  ('world-news',       'politics'),
  ('history',          'culture'),
  ('books',            'culture'),
  ('criticism',        'culture'),
  ('poetry',           'culture'),
  ('interviews',       'culture');

alter table public.articles disable trigger articles_touch;

-- Whole sections.
update public.articles a
   set category_id = n.id
  from section_map m
  join public.categories o on o.slug = m.old_slug
  join public.categories n on n.slug = m.new_slug
 where a.category_id = o.id;

-- Individual stories filed in the wrong place.
update public.articles set category_id = (select id from public.categories where slug = 'culture')
 where slug = 'a-recording-starts-with-a-yes';
update public.articles set category_id = (select id from public.categories where slug = 'essays')
 where slug in ('a-week-at-yale', 'thankful-for-what-exactly', 'the-strange-experience-of-outgrowing-yourself');

alter table public.articles enable trigger articles_touch;

update public.videos v
   set category_id = n.id
  from section_map m
  join public.categories o on o.slug = m.old_slug
  join public.categories n on n.slug = m.new_slug
 where v.category_id = o.id;

-- Readers who followed a retired section follow its replacement.
insert into public.subscriber_categories (subscriber_id, category_id)
select sc.subscriber_id, n.id
  from public.subscriber_categories sc
  join public.categories o on o.id = sc.category_id
  join section_map m on m.old_slug = o.slug
  join public.categories n on n.slug = m.new_slug
on conflict do nothing;

-- Author topic lists: map, then drop duplicates, keeping order.
update public.authors au
   set related_topics = (
     select coalesce(array_agg(slug order by first_pos), '{}')
       from (
         select coalesce(m.new_slug, t.slug) as slug, min(t.pos) as first_pos
           from unnest(au.related_topics) with ordinality as t(slug, pos)
           left join section_map m on m.old_slug = t.slug
          group by 1
       ) mapped
   )
 where au.related_topics && (select array_agg(old_slug) from section_map);

delete from public.categories where slug in (select old_slug from section_map);

-- Masthead order.
update public.categories c
   set sort_order = o.pos
  from (values
    ('local-news', 1), ('politics', 2), ('education', 3), ('culture', 4),
    ('faith', 5), ('opinion', 6), ('essays', 7)
  ) as o(slug, pos)
 where c.slug = o.slug;

commit;
