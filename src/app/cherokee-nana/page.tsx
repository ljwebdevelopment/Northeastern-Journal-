import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowUpRight, Facebook, Mic, Quote, Rss as SubstackIcon, Twitter, Youtube } from "lucide-react";
import { getArticlesByAuthor, getAuthorBySlug, getVideos } from "@/lib/content/api";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd, personJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ArticleCard } from "@/components/article/article-card";
import { VideoCard } from "@/components/shared/video-card";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";
import { PageSection, hasText } from "@/components/shared/page-section";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Cherokee Nana",
  description:
    "Cherokee Nana's personal brand hub: biography, columns, videos, podcast, quotes, reading list, and timeline.",
  alternates: { canonical: `${siteConfig.url}/cherokee-nana` },
};

/*
 * Built-in copy for the hub, used only where her author profile (edited in
 * /admin/profile) leaves the matching field empty. Profile data always wins.
 */
const fallbackFeaturedQuote =
  "Listening is the first civic duty. Everything I've ever written started with sitting still long enough to hear someone else's version of the truth.";

const fallbackQuotes = [
  "“A family that argues at the table is a family that still trusts each other.”",
  "“The news is just the neighborhood, written down.”",
  "“Memory is a civic resource. We ought to fund it like one.”",
];

const fallbackReadingList = [
  { title: "The Porch Light", note: "My own collection of essays on neighborliness." },
  { title: "What the River Remembers", note: "Victor's history of the county's waterways." },
  { title: "The Long Table", note: "Renata's love letter to Main Street." },
];

const fallbackTimeline = [
  { year: "1968", label: "The Journal's earliest predecessor begins as a mimeographed community bulletin." },
  { year: "1991", label: "Cherokee Nana writes her first Sunday column." },
  { year: "2015", label: "The Sunday Letter newsletter launches." },
  { year: "2026", label: "Northeastern Journal relaunches as a full civic platform." },
];

const socialLinks = [
  { key: "substack", icon: SubstackIcon, label: "Substack" },
  { key: "youtube", icon: Youtube, label: "YouTube" },
  { key: "twitter", icon: Twitter, label: "Twitter" },
  { key: "facebook", icon: Facebook, label: "Facebook" },
] as const;

export default async function CherokeeNanaPage() {
  const author = await getAuthorBySlug("cherokee-nana");
  if (!author) notFound();

  const [columns, videos] = await Promise.all([
    getArticlesByAuthor("cherokee-nana"),
    getVideos(),
  ]);
  const herVideos = videos.filter((v) => v.playlist === "Cherokee Nana Talks");
  const popularColumns = columns.filter((c) => c.mostRead || c.trending);
  const recentColumns = columns.slice(0, 6);
  const featuredVideos = herVideos.length ? herVideos : videos.slice(0, 2);

  const featuredQuote = author.featuredQuote?.trim() || fallbackFeaturedQuote;
  const quotes = author.quotes?.length
    ? author.quotes.map((q) => `\u201c${q.text}\u201d`)
    : fallbackQuotes;
  const readingList = author.readingList?.length
    ? author.readingList.map((r) => ({ title: r.title, note: r.note ?? "" }))
    : fallbackReadingList;
  const timeline = author.timeline?.length ? author.timeline : fallbackTimeline;

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            personJsonLd(author),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Cherokee Nana", url: `${siteConfig.url}/cherokee-nana` },
            ]),
          ]),
        }}
      />

      {/* Flagship hero: portrait + featured quote */}
      {/* Same seam as the author profile hero: the portrait straddles the
          edge between the cream page and the red band (.profile-hero). */}
      <section className="profile-hero relative overflow-hidden text-brand-foreground [--seam:12.5rem] sm:[--seam:13rem] lg:[--seam:8.5rem]">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[var(--seam)] opacity-[0.06]" aria-hidden>
          <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full border-[3px] border-white" />
          <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full border-[3px] border-white" />
        </div>
        <div className="content-container relative grid gap-10 pb-14 pt-8 sm:pt-10 lg:grid-cols-[22rem_1fr] lg:items-start lg:pb-20 lg:pt-12">
          <div className="relative mx-auto aspect-[4/5] w-64 overflow-hidden rounded-2xl border-4 border-background bg-surface-muted shadow-2xl lg:mx-0 lg:w-full">
            <Image
              src={author.photo}
              alt={author.name}
              fill
              sizes="(min-width: 1024px) 22rem, 16rem"
              priority
              className="object-cover"
            />
          </div>
          <div className="lg:pt-[calc(var(--seam)-3rem+2.5rem)]">
            <p className="kicker-inverted">Founding Columnist &middot; Flagship Voice</p>
            <h1 className="mt-3 font-serif text-4xl font-bold sm:text-6xl">{author.name}</h1>
            {hasText(featuredQuote) && (
              <div className="mt-6 max-w-2xl">
                <Quote className="h-8 w-8 text-white/40" aria-hidden="true" />
                <p className="mt-2 text-balance font-serif text-2xl italic leading-snug text-white sm:text-3xl">
                  {featuredQuote}
                </p>
              </div>
            )}
            {hasText(author.longBio) && (
              <p className="mt-6 max-w-2xl text-sm leading-relaxed text-white/80">
                {author.longBio}
              </p>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              {socialLinks
                .filter((s) => author.social[s.key])
                .map(({ key, icon: Icon, label }) => (
                  <a
                    key={key}
                    href={author.social[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
                  </a>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* Every section below renders only when it has real content; the first
          one that does show drops its top rule so it sits under the
          breadcrumbs cleanly. Her Substack has no feed integration yet, so it
          is linked from the hero buttons rather than given an empty embed. */}
      <div className="content-container [&>section:first-of-type]:border-t-0">
        <div className="pt-6">
          <Breadcrumbs items={[{ name: "Cherokee Nana", href: "/cherokee-nana" }]} />
        </div>

        <PageSection title="Recent Columns" show={recentColumns.length > 0}>
          <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {recentColumns.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </PageSection>

        <PageSection title="Popular Columns" show={popularColumns.length > 0}>
          <div className="mt-8 flex flex-col divide-y divide-border">
            {popularColumns.map((a, i) => (
              <div key={a.slug} className="flex items-baseline gap-4 py-3.5 first:pt-0">
                <span className="font-serif text-2xl font-bold text-brand">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <ArticleCard article={a} variant="compact" />
              </div>
            ))}
          </div>
        </PageSection>

        <PageSection title="Featured Videos" show={featuredVideos.length > 0}>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredVideos.map((v) => (
              <VideoCard key={v.slug} video={v} />
            ))}
          </div>
        </PageSection>

        <PageSection title="Podcast" show={hasText(author.podcastUrl)}>
          <a
            href={author.podcastUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 flex items-center gap-4 rounded-xl border border-border bg-surface p-6 transition-colors card-shadow hover:border-brand"
          >
            <Mic className="h-8 w-8 shrink-0 text-brand" aria-hidden="true" />
            <p className="font-serif text-lg font-bold">Listen to {author.name}</p>
            <ArrowUpRight className="ml-auto h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
          </a>
        </PageSection>

        {/* Quotes + Reading list: side by side when both exist, full width alone. */}
        {(quotes.length > 0 || readingList.length > 0) && (
          <section
            className={cn(
              "grid gap-8 border-t border-border py-10",
              quotes.length > 0 && readingList.length > 0 && "lg:grid-cols-2"
            )}
          >
            {quotes.length > 0 && (
              <div>
                <h2 className="rule-red font-serif text-2xl font-bold">Favorite Quotes</h2>
                <ul className="mt-8 space-y-4">
                  {quotes.map((q) => (
                    <li key={q} className="border-l-2 border-brand pl-4 font-serif text-lg italic text-foreground/85">
                      {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {readingList.length > 0 && (
              <div>
                <h2 className="rule-red font-serif text-2xl font-bold">Reading Recommendations</h2>
                <ul className="mt-8 space-y-3">
                  {readingList.map((r) => (
                    <li key={r.title} className="rounded-lg border border-border p-4 card-shadow">
                      <p className="font-semibold">{r.title}</p>
                      {hasText(r.note) && <p className="mt-1 text-sm text-muted">{r.note}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <PageSection title="Timeline" show={timeline.length > 0}>
          <ol className="mt-9 space-y-7 border-l-2 border-border pl-7">
            {timeline.map((t) => (
              <li key={`${t.year}-${t.label}`} className="relative">
                <span className="absolute -left-[2.15rem] top-1 h-3.5 w-3.5 rounded-full border-2 border-background bg-brand" />
                <p className="kicker">{t.year}</p>
                <p className="mt-1 text-sm text-foreground/85">{t.label}</p>
              </li>
            ))}
          </ol>
        </PageSection>

        {/* Only once her profile carries real speaking/booking details. */}
        <PageSection title="Speaking" show={hasText(author.speaking)}>
          <p className="mt-8 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-muted">
            {author.speaking}
          </p>
          {hasText(author.email) && (
            <a
              href={`mailto:${author.email}`}
              className="mt-4 inline-block rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground transition-opacity hover:opacity-90"
            >
              Request a Speaking Engagement
            </a>
          )}
        </PageSection>

        <div className="py-10">
          <NewsletterSignup />
        </div>
      </div>
    </div>
  );
}
