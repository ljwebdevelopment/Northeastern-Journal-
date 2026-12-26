-- =============================================================================
-- 0033 — Subcategories
-- -----------------------------------------------------------------------------
-- An optional second level under the seven sections. A separate table rather
-- than parent/child rows in `categories`, so everything that lists sections
-- (nav, reader preferences, author topics) keeps getting exactly seven.
--
-- Additive only: no existing row, column or policy is changed. Every existing
-- article simply has no subcategory. Safe to re-run.
-- =============================================================================

begin;

create table if not exists public.subcategories (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  slug        text not null,
  name        text not null,
  sort_order  int  not null default 100,
  created_at  timestamptz not null default now(),
  unique (category_id, slug),
  unique (id, category_id)
);

-- Same rules as categories: everyone reads, admins and editors write.
alter table public.subcategories enable row level security;
drop policy if exists "subcategories public read" on public.subcategories;
create policy "subcategories public read" on public.subcategories
  for select to anon, authenticated using (true);
drop policy if exists "subcategories staff write" on public.subcategories;
create policy "subcategories staff write" on public.subcategories
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select on public.subcategories to anon;
grant select, insert, update, delete on public.subcategories to authenticated;
grant all on public.subcategories to service_role;

-- Optional on every article. The two-column link makes the database refuse
-- a subcategory that belongs to a different category.
alter table public.articles add column if not exists subcategory_id uuid;
do $$ begin
  alter table public.articles
    add constraint articles_subcategory_fkey
    foreign key (subcategory_id, category_id)
    references public.subcategories (id, category_id)
    on delete set null (subcategory_id);
exception when duplicate_object then null; end $$;
create index if not exists articles_subcategory_idx
  on public.articles (subcategory_id, category_id);

insert into public.subcategories (category_id, slug, name, sort_order)
select c.id, s.slug, s.name, s.pos
from (values
  ('local-news', 'cherokee-nation-tribal-news', 'Cherokee Nation & Tribal News', 1),
  ('local-news', 'public-safety',        'Public Safety',         2),
  ('local-news', 'weather',              'Weather',               3),
  ('local-news', 'business',             'Business',              4),
  ('local-news', 'community',            'Community',             5),
  ('local-news', 'money-consumer',       'Money & Consumer',      6),
  ('politics',   'local-government',     'Local Government',      1),
  ('politics',   'oklahoma',             'Oklahoma',              2),
  ('politics',   'washington',           'Washington',            3),
  ('politics',   'elections',            'Elections',             4),
  ('education',  'k-12-schools',         'K-12 Schools',          1),
  ('education',  'higher-education',     'Higher Education',      2),
  ('education',  'career-trades',        'Career & Trades',       3),
  ('culture',    'arts-music',           'Arts & Music',          1),
  ('culture',    'history-heritage',     'History & Heritage',    2),
  ('culture',    'books',                'Books',                 3),
  ('culture',    'food',                 'Food',                  4),
  ('culture',    'events',               'Events',                5),
  ('faith',      'reflections',          'Reflections',           1),
  ('faith',      'churches-community',   'Churches & Community',  2),
  ('opinion',    'editorials',           'Editorials',            1),
  ('opinion',    'columns',              'Columns',               2),
  ('opinion',    'guest-columns',        'Guest Columns',         3),
  ('opinion',    'letters-to-the-editor','Letters to the Editor', 4),
  ('essays',     'personal-essays',      'Personal Essays',       1),
  ('essays',     'family-generations',   'Family & Generations',  2)
) as s(category, slug, name, pos)
join public.categories c on c.slug = s.category
on conflict (category_id, slug) do nothing;

commit;
