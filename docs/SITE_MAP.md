# Site Map — where things live

A reference for making changes to northeasternjournal.com. Paths are relative
to the repo root.

## Framework, running locally, deploying

- **Next.js 16** App Router (Server Components + Server Actions), **React 19**,
  **TypeScript**, **Tailwind CSS v4** (`src/app/globals.css`, `postcss.config.mjs`).
- Backend: **Supabase** (Postgres, Auth, Storage, RLS). Email: **Resend**.
  Rich text: **TipTap**. Analytics: `@vercel/analytics`.
- Note: Next 16 renamed middleware — it lives in `src/proxy.ts` (session
  refresh + `/admin` gate).

**Run locally**

```bash
npm install
cp .env.example .env.local   # all values optional
npm run dev                  # http://localhost:3000
```

Other scripts: `npm run build`, `npm run start`, `npm run lint`,
`npm run typecheck`, `npm test`. With no Supabase env vars the site boots with empty
content (placeholder archive is now empty — see below) and `/admin` shows a
setup notice. Full walkthrough: `docs/SETUP.md`.

**Deploy**

- **Vercel**, Git-connected: pushes to `main` deploy production. Env vars are
  set in the Vercel project (same keys as `.env.example`).
- `vercel.json` — one cron: `/api/cron/publish-scheduled` daily at `0 11 * * *`
  UTC (Hobby-plan limit). Secured with `CRON_SECRET`.
- `.github/workflows/article-audio.yml` — GitHub Action (on push to `main`,
  every 30 min, manual) that records "Listen" MP3s with Kokoro, commits them to
  `public/audio/` and `src/lib/content/article-audio.json`; that commit
  triggers a Vercel redeploy. Script: `scripts/audio/generate_article_audio.py`.
- Caching: Supabase reads go through `fetch` with
  `next: { revalidate, tags: [CONTENT_CACHE_TAG] }` (`src/lib/supabase/server.ts`).
  Admin saves call `updateTag(CONTENT_CACHE_TAG)` + `revalidatePath("/", "layout")`
  (`refreshPublicSite()` in `src/app/admin/actions.ts`). Homepage and article
  pages also `export const revalidate = 300`.

## Where things live

| Thing | File(s) |
|---|---|
| Root layout (fonts, header/footer mount, JSON-LD) | `src/app/layout.tsx` |
| **Homepage** | `src/app/page.tsx` |
| Homepage story blocks (`FrontPageStory`, `ThumbStory`, `StoryImage`, `StoryMeta`, `ColumnHead`, `storyDeck`) | `src/components/home/front-page-story.tsx` |
| **Article page template** | `src/app/article/[category]/[slug]/page.tsx` |
| Article sub-components (cards, like, comments, share, listen, lightbox, reading progress, reader controls, view tracker, prose classes) | `src/components/article/*` |
| **Header / masthead** (incl. mobile nav) | `src/components/layout/header.tsx` |
| Masthead logo mark / weather / search `/` shortcut / back-to-top | `src/components/layout/{nj-mark,weather,search-shortcut,back-to-top}.tsx` (weather data: `src/lib/weather.ts`, `src/app/api/weather/route.ts`) |
| **Footer** (incl. Contact block: tips email, About, Write for Us) | `src/components/layout/footer.tsx`; email in `siteConfig.contactEmail` |
| Nav + footer columns (built from published sections) | `src/lib/navigation.ts`; evergreen links + social URLs in `src/lib/site-config.ts` |
| **The seven sections** + retired-section map | `src/lib/content/sections.ts` (Local News, Politics, Education, Culture, Faith, Opinion, Essays); redirects in `next.config.ts`; DB consolidation in migration 0023 |
| **Newsletter signup component** | `src/components/shared/newsletter-signup.tsx` → `src/app/api/newsletter/subscribe/route.ts` (also `confirm/`, `unsubscribe/`) |
| **About** | `src/app/about/page.tsx` |
| **Newsletter** page (+ archive, issue, preferences, confirmed/unsubscribed) | `src/app/newsletter/page.tsx`, `src/app/newsletter/*` |
| **Write for Us** (`/contribute`) | `src/app/contribute/page.tsx` |
| **Advertise With Us** (`/advertise`) | `src/app/advertise/page.tsx`, `src/components/advertise/*`; prices in `src/lib/ads/pricing.ts`, Stripe price IDs in `src/lib/ads/stripe-prices.ts`; checkout in `src/app/api/ads/*` and `src/lib/ads/orders.ts`, all behind `ADS_CHECKOUT_ENABLED`; orders table and private `ad-images` bucket in migration 0035; review at `/admin/advertising`. Setup: `docs/ADS_SETUP.md` |
| Advertiser's ad on story pages | `src/components/shared/site-ad.tsx` → `src/lib/ads/site-ads.ts` (approved and paid only) |
| **Support the Journal** (`/donate`) | `src/app/donate/page.tsx`, `src/components/donate/*`; amounts and rules in `src/lib/donations/donation.ts`, tax note in `siteConfig.donationTaxNote`; checkout, webhook and manage link in `src/app/api/donate/*` and `src/lib/donations/records.ts`, new donations behind `DONATIONS_CHECKOUT_ENABLED`; migration 0037. Setup: `docs/DONATIONS.md` |
| **Donors** (`/admin/donors`, administrators only) | `src/app/admin/donors/*`; built from the Finances ledger by `donor_list()` |
| **Finances** (`/admin/finances`, administrators only) | `src/app/admin/finances/*`, `src/components/admin/finances/*`, `src/lib/finances/*`; Stripe webhook `src/app/api/finances/webhook`, nightly job `src/app/api/cron/finances`; ledger, access rules and receipts bucket in migration 0036. Setup: `docs/FINANCES.md` |
| Section sponsor line (off by default) | `src/components/shared/section-sponsor.tsx`; `categories.sponsor_*`, set at `/admin/advertising` |
| **Cherokee Nana** | `src/app/cherokee-nana/page.tsx` (reads author slug `cherokee-nana`; footer link hidden if that author doesn't exist) |
| **Comment system** | UI: `src/components/article/comment-section.tsx`; API: `src/app/api/articles/[slug]/comments/route.ts`, `src/app/api/comments/[id]/route.ts`; DB: `article_comments` table + `get_/add_/delete_article_comment` functions in `supabase/migrations/0009_article_engagement.sql` |
| **Editor / admin area** | `src/app/admin/*` (layout gates via `requireNewsroomUser`, `force-dynamic`); server actions `src/app/admin/actions.ts`; components `src/components/admin/*` (article editor, TipTap rich text, autosave, image upload, revision history, newsletter composer); roles `src/lib/auth/roles.ts`; login `src/app/login/*`, `src/app/auth/*` |
| **Subcategories** (optional second level) | Table `subcategories` (migration 0033); public pages use only `getLiveSubcategories()` in `api.ts` (rule in `src/lib/content/subcategories.ts`), so empty ones are hidden; page at `src/app/category/[slug]/[subcategory]/page.tsx`; the editor lists all of them |
| **Series** (articles told in parts) | Table `series`, plus `series_id` and `series_part` on `articles` (migration 0034); rules in `src/lib/content/series.ts`; read through `getSeries()`, `getSeriesBySlug()` and `getSeriesForArticle()` in `api.ts`, which only ever see published parts; managed at `/admin/series`; pages at `/series` and `/series/[slug]`. Archiving takes a series off `/series`, the footer and the editor's list; its own page and article links keep working |
| **Article layouts** | `articles.layout`: `standard` or `two_answers` (migration 0034). Two answers keeps its text in `articles.two_answers` (`{intro, answers: [{author_id, html}]}`, in display order) and a joined copy in `body_html` for search, reading time and anything that reads a plain body. The first answer's author is `author_id`, the second the only co-author. Rendered by `src/components/article/two-answers-body.tsx`; rules in `src/lib/content/two-answers.ts` |
| Other public pages | `category/[slug]`, `tag/`, `author/[slug]`, `authors/`, `search/`, `letters/`, `books/`, `videos/`, `conversations/`, `privacy/`, `preview/[token]` under `src/app/` |
| Feeds / SEO | `src/app/{rss.xml,atom.xml}/route.ts`, `sitemap.ts`, `robots.ts`, `opengraph-image.tsx`, `src/lib/jsonld.ts`, `src/lib/social-image.ts` |
| Email templates | `src/lib/email/templates.ts`, sending in `src/lib/email/send.ts` |

### Homepage blocks (`src/app/page.tsx`)

Placement uses a `take()` helper so a story appears once in the news hole and bands.
Opinion pieces (content type `opinion`) are kept out of the news slots.

| Block | How it's chosen | Rendered with |
|---|---|---|
| **Lead story** | first of featured non-opinion → featured → news | `FrontPageStory variant="lead"` (label "Breaking"/"Top Story") |
| Secondary (2 under the lead) | featured news → news | `FrontPageStory variant="secondary"` |
| **More top stories** (left column, sr-only heading `home-briefs`) | next 4 news | `FrontPageStory variant="brief"` |
| **Opinion** (right rail) | 4 from opinion family | `ThumbStory` with byline above |
| **Latest** (right rail) | `articles.slice(0, 6)` — not deduped | `ThumbStory` + `relativeTime()` |
| **Section blocks** ("bands") | masthead order, max 6, 4 stories each, need ≥2 unplaced recent stories (`siteConfig.homepage`); News only in Local News/Politics/Education; odd last band dropped | `ColumnHead` + `StoryImage` + `ThumbStory` |
| **Most Read** | `getMostReadArticles()` — `view_count > 0` only, top 5; hidden if empty | numbered `ThumbStory` list |
| Newsletter | — | `NewsletterSignup` |
| Section index | categories with ≥1 article | links |

## How articles are stored

Postgres table `public.articles` (`supabase/migrations/0001_initial_schema.sql`,
extended by later migrations). Read via `src/lib/content/supabase-source.ts`
(`ARTICLE_SELECT`, `mapArticle()`) into the domain type `Article` in
`src/lib/content/types.ts`. All pages read through `src/lib/content/api.ts`
(merges Supabase with the placeholder archive in `src/lib/content/data.ts`,
which is now **empty** except for the `categories` reference list).

| Field | DB | `Article` |
|---|---|---|
| Category | `category_id` → `categories (slug, name)` | `category: CategorySlug` (union in `types.ts`; unknown slugs pass through; null → `"local-news"`) |
| Subcategory | `subcategory_id` → `subcategories (slug, name)`, optional; the database requires it to belong to `category_id` | `subcategory?: { slug, name }` |
| Tags | `article_tags` join → `tags (slug, name)` | `tags: string[]` (tag **slugs**) |
| Author | `author_id` → `authors`; co-authors `article_coauthors`, featured contributors `article_mentions` (migration 0018) | `authorSlug`, `coAuthorSlugs`, `featuredAuthorSlugs` |
| Dates | `published_at`, `scheduled_for`, `created_at`, `updated_at`, `notified_at`, `display_updated_at` (timestamptz, UTC) | `publishedAt` (falls back to `created_at`, then now), `updatedAt`, `displayUpdatedAt` — ISO strings |
| Content type | `content_type` (news/opinion/press, null = derive), `content_source` (migration 0022) | `contentType`, `contentSource`. Rules, labels and defaults in `src/lib/content/content-type.ts`; label UI in `src/components/article/content-type-label.tsx`; backfill: `npm run backfill:content-type` |
| Status | `status` enum `draft/scheduled/published/archived` (+ `in_review`, migration 0011) | — (only published + `published_at <= now()` are fetched) |
| View count | `view_count bigint`, incremented by `increment_article_view` RPC (0005) via `POST /api/articles/[slug]/view` (fired by `ViewTracker`, deduped by sessionStorage + 6h cookie) | `viewCount` |
| Like count | `like_count` (0009), `set_article_like` RPC via `/api/articles/[slug]/like` | `likeCount` |
| Excerpt | `excerpt text not null default ''` | `excerpt`; homepage falls back to first body sentence via `storyDeck()` |
| Other | `subtitle`, `body_html` (sanitized), `body_markdown`, `featured_image_url/alt/caption`, `seo_title`, `meta_description`, `canonical_url`, `reading_minutes`, `word_count`, `region`, `is_featured/is_breaking/is_trending`, `notify_subscribers` | same names camelCased; `body` = paragraphs from HTML |

Display helpers: `formatViews()` in `src/lib/format-views.ts` (1.2K / 3M).

## Dates, times and time zone

- **Everything goes through `src/lib/dates.ts`**, in `America/Chicago`
  (`SITE_TIME_ZONE`). Timestamps are stored in UTC; they are only converted
  when shown. Never call `toLocaleDateString()` / `toLocaleTimeString()`
  directly: `npm test` fails if anything outside the helper does.
- Reader formats: `formatDate` ("December 11, 2026": bylines, cards,
  archives), `formatWeekdayDate` (masthead, newsletter), `formatDateTime`
  (the "Updated" line), `formatMonthDay` (emails), short variants for the
  newsroom, `siteYear` (footer).
- Machine formats: `toIsoOffset` gives "2026-12-11T23:21:00-06:00" for
  `<time dateTime>`, JSON-LD and sitemap `lastmod`. RSS (`toUTCString`) and
  Atom (`toISOString`) stay in GMT/UTC, the same instant.
- **Relative times** ("13 hours ago", then the date past 24 hours) are
  rendered by `<RelativeTime>` (`src/components/shared/relative-time.tsx`):
  the server and cached HTML get the date, and the browser swaps in the age
  and keeps it ticking. Used by the homepage Latest list and comments.
- **Masthead dateline** is filled in by the browser (`TodayLabel` in
  `header.tsx`); the server renders a blank, since the masthead is cached.
- **Newsroom inputs** (`datetime-local` for scheduling and "Updated") are
  entered in Central time: `toSiteInputValue` / `fromSiteInputValue`.
- **"Updated" line:** `articles.display_updated_at` (migration 0021), set by
  an editor in the article editor's Publishing panel. Shown under the byline
  only when set. Not `updated_at`, which moves on every save and view.
- The admin calendar buckets by Central day. Analytics days come from
  Postgres `current_date` (UTC days) and are shown as plain calendar days
  (`formatCalendarDay`).

## Images

- Rendered with **`next/image`** everywhere on the public site (lazy-loaded by
  default; the homepage lead and article lead image pass `priority`, the
  article lead also `fetchPriority="high"`). Each call sets `sizes`.
- Optimizer config in `next.config.ts`: AVIF/WebP, `deviceSizes`
  `[640, 750, 828, 1080, 1200, 1920]`, `imageSizes` `[40…384]`, 30-day
  `minimumCacheTTL`. Allowed remote hosts: the Supabase Storage host (from
  `NEXT_PUBLIC_SUPABASE_URL`), `picsum.photos`, `img.youtube.com`.
- **Placeholders / missing images:** no blur placeholders. If an article has no
  `featured_image_url`, `mapArticle` substitutes `/logo-mark.svg`. On the
  homepage, `StoryImage` treats that as "no cover" (`hasCover()`) and renders a
  solid brand-red block with the section name. The article page lead image and
  `ArticleCard` do **not** check this — they render the SVG mark.
- **Resizing on upload:** `src/components/admin/downscale-image.ts` shrinks
  images in the browser before upload (long edge 1600px, JPEG q0.82; skips
  GIF/SVG). Upload hook: `src/components/admin/use-image-upload.ts`.
- **Emails / share cards:** `cdnImage()` in `src/lib/image-cdn.ts` rewrites
  Storage URLs through `/_next/image` at a snapped width (keep its
  `ALLOWED_WIDTHS` in sync with `next.config.ts`). OG images:
  `src/lib/social-image.ts`.
- Admin previews use `unoptimized` `next/image`; `image-lightbox.tsx` enlarges
  images inside `[data-zoomable]` using the largest `srcset` candidate.
