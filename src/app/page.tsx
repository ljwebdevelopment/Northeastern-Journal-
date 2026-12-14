import Link from "next/link";
import { SectionHeader } from "@/components/shared/section-header";
import { siteConfig } from "@/lib/site-config";
import { formatMonthDay, toIsoOffset } from "@/lib/dates";
import { AdSlot } from "@/components/shared/ad-slot";
import { AD_SLOTS } from "@/lib/ads";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";
import { AuthorCard } from "@/components/shared/author-card";
import {
  ColumnHead,
  FrontPageStory,
  StoryImage,
  StoryMeta,
  ThumbStory,
  headlineLink,
  kickerClass,
  storyDeck,
  storyHref,
} from "@/components/home/front-page-story";
import { ContentTypeLabel } from "@/components/article/content-type-label";
import {
  getArticles,
  getAuthors,
  getCategories,
  getFeaturedArticles,
  getMostReadArticles,
  getWeekItems,
} from "@/lib/content/api";
import { isContentDegraded } from "@/lib/content/outage";
import { ServiceNotice } from "@/components/shared/service-notice";
import type { Article, CategorySlug } from "@/lib/content/types";
import { RelativeTime } from "@/components/shared/relative-time";
import { ThisWeekStrip } from "@/components/home/this-week-strip";
import { pickMostRead, sectionBlockPool } from "@/lib/content/homepage-sections";
import { SECTION_SLUGS } from "@/lib/content/sections";

// Short revalidate so the outage notice retires itself once the backend
// recovers — no redeploy needed. ("Latest" ages are computed in the browser,
// so they don't depend on this.)
export const revalidate = 300;

/** Section blocks below the fold follow the masthead order. */
const SECTION_ORDER: readonly CategorySlug[] = SECTION_SLUGS;

const MAX_SECTION_BANDS = 6;
const STORIES_PER_BAND = 4;
const MIN_STORIES_PER_BAND = 2;

export default async function HomePage() {
  const { mostReadDays, mostReadFallbackDays } = siteConfig.homepage;
  const [articles, featured, readRecent, readFallback, authors, categories, weekItems] = await Promise.all([
    getArticles(),
    getFeaturedArticles(),
    getMostReadArticles(mostReadDays),
    getMostReadArticles(mostReadFallbackDays),
    getAuthors(),
    getCategories(),
    getWeekItems(siteConfig.homepage.thisWeekDays, siteConfig.homepage.thisWeekMax),
  ]);

  // The archive is unreachable, not empty. Saying "the first edition is on
  // its way" to readers who have been reading for months is worse than
  // saying nothing.
  if (articles.length === 0 && isContentDegraded()) {
    return <ServiceNotice />;
  }

  // Nothing published yet — a front page with no front is worse than a
  // deliberate holding page.
  if (articles.length === 0) {
    return (
      <>
        <section className="content-container py-20 text-center">
          <p className="kicker">Northeastern Journal</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-balance font-serif text-4xl font-bold leading-tight sm:text-5xl">
            {siteConfig.tagline}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted">
            The first edition is on its way. Subscribe and you&apos;ll get our
            reporting the moment it publishes.
          </p>
          <div className="mx-auto mt-10 max-w-xl">
            <NewsletterSignup source="home-launch" />
          </div>
        </section>

        {authors.length > 0 && (
          <section className="bg-surface py-12">
            <div className="content-container">
              <SectionHeader
                title="Our Contributors"
                description="The people behind the reporting."
                href="/authors"
              />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {authors.map((a) => (
                  <AuthorCard key={a.slug} author={a} />
                ))}
              </div>
            </div>
          </section>
        )}
      </>
    );
  }

  // --- Bylines ---------------------------------------------------------------

  const nameOf = new Map(authors.map((a) => [a.slug, a.name]));
  const byline = (article: Article) => {
    const names = [article.authorSlug, ...(article.coAuthorSlugs ?? [])]
      .map((slug) => nameOf.get(slug))
      .filter((n): n is string => Boolean(n));
    if (names.length <= 1) return names[0];
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  };

  // --- Story placement ---------------------------------------------------------
  // Each story appears once in the news hole and section bands. `take` pulls
  // the next unplaced stories from a pool and marks them placed.

  const placed = new Set<string>();
  const take = (pool: Article[], count: number) => {
    const picked: Article[] = [];
    for (const a of pool) {
      if (picked.length >= count) break;
      if (placed.has(a.slug)) continue;
      placed.add(a.slug);
      picked.push(a);
    }
    return picked;
  };

  // Opinion pieces run in the Opinion column, never in the news slots. The
  // content type is set per story, so a column filed under Politics still
  // counts as opinion.
  const isOpinion = (a: Article) => a.contentType === "opinion";
  const news = articles.filter((a) => !isOpinion(a));
  const opinionPool = articles.filter(isOpinion);
  // A thin news week shouldn't leave holes on the front: fall back to
  // everything, newest first.
  const newsOrAll = news.length >= 7 ? news : articles;
  const featuredNews = featured.filter((a) => !isOpinion(a));

  // "Lead the homepage" (stored as is_breaking) pins a story to the lead slot.
  // `articles` is newest-first, so the most recently published pick wins and
  // the previous one steps down on its own when the next is posted.
  const pinnedLead = articles.find((a) => a.breaking);
  const [lead] = take([...(pinnedLead ? [pinnedLead] : []), ...featuredNews, ...featured, ...newsOrAll], 1);
  const secondary = take([...featuredNews, ...newsOrAll], 2);
  const briefs = take(newsOrAll, 4);
  const opinion = take(opinionPool, 4);
  // Latest is a timeline, not a placement: it lists the newest stories
  // whether or not they appear elsewhere on the page.
  const latest = articles.slice(0, 6);
  // Ranked by recent reads, never press releases or the lead itself, and 3
  // or 6 long so the grid fills evenly.
  const mostRead = pickMostRead(readRecent, readFallback, new Set(lead ? [lead.slug] : []));

  // The page is cached for `revalidate` seconds, so the 30-day cutoff can be
  // up to that much stale; harmless at day scale.
  const renderedAt = new Date().getTime();
  const rank = (slug: CategorySlug) => {
    const i = SECTION_ORDER.indexOf(slug);
    return i === -1 ? 99 : i;
  };
  const bands = [...categories]
    .sort((a, b) => rank(a.slug) - rank(b.slug))
    .map((c) => {
      // Recent stories only, and News only in the news sections (rules in
      // siteConfig.homepage). Fewer stories beat old ones.
      const pool = sectionBlockPool(articles, c.slug, siteConfig.homepage, renderedAt).filter(
        (a) => !placed.has(a.slug)
      );
      // A band of one story looks like a mistake; leave it to the section page.
      if (pool.length < MIN_STORIES_PER_BAND) return null;
      return { category: c, stories: take(pool, STORIES_PER_BAND) };
    })
    .filter((b): b is NonNullable<typeof b> => b !== null)
    .slice(0, MAX_SECTION_BANDS);
  // Bands sit two to a row on desktop; an odd one out would leave half a row
  // empty with a column rule beside nothing. Its stories stay one click away
  // in the section index at the foot of the page.
  if (bands.length > 1 && bands.length % 2 === 1) bands.pop();

  return (
    <div className="content-container pb-6 pt-6 lg:pt-8">
      {/* The masthead nameplate is the site header; the page's one h1 names
          the publication for search engines and screen readers. */}
      <h1 className="sr-only">
        {siteConfig.name} — {siteConfig.tagline}
      </h1>

      <ThisWeekStrip items={weekItems} className="mb-6 lg:mb-8" />

      {/* ---- Above the fold ---------------------------------------------------
          Source order is lead column, briefs, rail, so on a phone the lead
          story comes first. Grid order rearranges them into three columns. */}
      <div className="grid gap-y-10 md:grid-cols-2 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,2.6fr)_minmax(0,1.15fr)] lg:gap-y-0">
        <section
          aria-label="Top stories"
          className="md:col-span-2 lg:order-2 lg:col-span-1 lg:border-x lg:border-border lg:px-7"
        >
          {lead && (
            <FrontPageStory
              article={lead}
              byline={byline(lead)}
              variant="lead"
              label="Top Story"
              priority
            />
          )}

          {secondary.length > 0 && (
            <div className="mt-8 grid gap-8 border-t border-foreground/80 pt-6 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-border">
              {secondary.map((a) => (
                <FrontPageStory
                  key={a.slug}
                  article={a}
                  byline={byline(a)}
                  variant="secondary"
                  className="sm:px-5 sm:first:pl-0 sm:last:pr-0"
                />
              ))}
            </div>
          )}
        </section>

        {briefs.length > 0 && (
          <section
            aria-labelledby="home-briefs"
            className="md:border-r md:border-border md:pr-6 lg:order-1 lg:border-r-0 lg:pr-7"
          >
            <h2 id="home-briefs" className="sr-only">
              More top stories
            </h2>
            <div className="divide-y divide-border border-t border-foreground/80 pt-4 md:border-t-0 md:pt-0">
              {briefs.map((a) => (
                <FrontPageStory
                  key={a.slug}
                  article={a}
                  byline={byline(a)}
                  variant="brief"
                  className="py-5 first:pt-0"
                />
              ))}
            </div>
          </section>
        )}

        <aside aria-label="Opinion and latest" className="flex flex-col gap-10 md:pl-6 lg:order-3 lg:pl-7">
          {opinion.length > 0 && (
            <section>
              <ColumnHead title="Opinion" href="/category/opinion" />
              <div className="divide-y divide-border">
                {opinion.map((a) => {
                  const who = byline(a);
                  return (
                    <ThumbStory
                      key={a.slug}
                      article={a}
                      className="py-3.5 first:pt-0"
                      above={who && <span className={kickerClass}>{who}</span>}
                    />
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <ColumnHead title="Latest" />
            <ol className="divide-y divide-border">
              {latest.map((a) => (
                <li key={a.slug} className="py-3 first:pt-0">
                  <ThumbStory
                    article={a}
                    above={
                      // Relative ages are computed in the browser, never baked
                      // into this cached page; see <RelativeTime>.
                      <RelativeTime
                        value={a.publishedAt}
                        className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted"
                      />
                    }
                  />
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <AdSlot slot={AD_SLOTS.home} className="mx-auto mt-12 max-w-4xl" />

      {/* ---- Sections ------------------------------------------------------
          Two bands to a row on desktop, separated by a column rule: each
          leads with one story and its picture, then a few more with
          thumbnails. */}
      {bands.length > 0 && (
        <div className="mt-12 grid gap-y-12 lg:grid-cols-2 lg:gap-x-0">
          {bands.map(({ category, stories: [first, ...rest] }) => (
            <section
              key={category.slug}
              aria-labelledby={`band-${category.slug}`}
              className="lg:border-border lg:odd:border-r lg:odd:pr-7 lg:even:pl-7"
            >
              <ColumnHead
                id={`band-${category.slug}`}
                title={category.name}
                href={`/category/${category.slug}`}
              />
              <article className="group grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <StoryImage
                  article={first}
                  ratio="3/2"
                  // Full width on phones, but requested at 60% of it: still
                  // sharp at phone pixel densities, and about half the bytes
                  // (750px instead of 1200px on a 3x iPhone).
                  sizes="(min-width: 1024px) 220px, (min-width: 640px) 40vw, 60vw"
                />
                <div className="min-w-0">
                  <ContentTypeLabel article={first} className="mb-1.5" />
                  <h3 className="text-balance font-serif text-xl font-bold leading-snug text-foreground">
                    <Link href={storyHref(first)} className={headlineLink}>
                      {first.title}
                    </Link>
                  </h3>
                  <p className="mt-1.5 line-clamp-2 font-serif text-sm leading-relaxed text-foreground/80">
                    {storyDeck(first)}
                  </p>
                  <StoryMeta article={first} byline={byline(first)} />
                </div>
              </article>
              {rest.length > 0 && (
                <ul className="mt-5 divide-y divide-border border-t border-border">
                  {rest.map((a) => (
                    <li key={a.slug} className="py-3">
                      <ThumbStory
                        article={a}
                        meta={<StoryMeta article={a} byline={byline(a)} />}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {/* ---- Most Read: only once readers have actually read something. --- */}
      {mostRead.length > 0 && (
        <section aria-labelledby="home-most-read" className="mt-12">
          <ColumnHead id="home-most-read" title="Most Read" />
          <ol
            className={`grid gap-x-8 ${mostRead.length === 6 ? "sm:grid-cols-2 lg:grid-cols-3" : "lg:grid-cols-3"}`}
          >
            {mostRead.map((a, i) => (
              <li key={a.slug} className="flex items-start gap-3 border-b border-border py-3">
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 font-serif text-3xl font-extrabold leading-none text-accent"
                >
                  {i + 1}
                </span>
                <ThumbStory
                  article={a}
                  className="flex-1"
                  meta={
                    <p className="mt-1 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                      <time dateTime={toIsoOffset(a.publishedAt)}>{formatMonthDay(a.publishedAt)}</time>
                    </p>
                  }
                />
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ---- Newsletter ---------------------------------------------------- */}
      <section className="mt-14">
        <NewsletterSignup />
      </section>

      {/* ---- Section index ------------------------------------------------- */}
      <nav aria-label="All sections" className="mt-12 border-t border-foreground/80 pt-3">
        <h2 className="font-sans text-xs font-bold uppercase tracking-[0.16em]">Sections</h2>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          {categories
            .filter((c) => articles.some((a) => a.category === c.slug))
            .map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/category/${c.slug}`}
                  className={`font-sans text-sm text-foreground/80 hover:text-foreground ${headlineLink}`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </div>
  );
}
