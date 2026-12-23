import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import {
  getArticleBySlug,
  getArticleAudio,
  getArticleComments,
  getArticles,
  bylineSlugs,
  getAuthorsBySlugs,
  getAuthorSubscriberCount,
  getCategory,
  getRelatedArticles,
} from "@/lib/content/api";
import { subcategoryHref } from "@/lib/content/subcategories";
import { siteConfig } from "@/lib/site-config";
import { socialImage, twitterMetadata, xHandle } from "@/lib/social-image";
import { articleJsonLd, breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ArticleCard } from "@/components/article/article-card";
import { ShareButtons } from "@/components/article/share-buttons";
import { ReadingProgress } from "@/components/article/reading-progress";
import { ReaderControls } from "@/components/article/reader-controls";
import { LikeButton } from "@/components/article/like-button";
import { ListenButton } from "@/components/article/listen-button";
import { ImageLightbox } from "@/components/article/image-lightbox";
import { AuthorSubscribe } from "@/components/shared/author-subscribe";
import { GuestByline } from "@/components/article/guest-byline";
import { CommentSection } from "@/components/article/comment-section";
import { CorrectionNote } from "@/components/article/correction-note";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";
import { ARTICLE_PROSE_CLASS } from "@/components/article/prose";
import { ContentTypeLabel, OpinionNote } from "@/components/article/content-type-label";
import { isPartnerContent, sectionRepeatsLabel } from "@/lib/content/content-type";
import { AdSlot } from "@/components/shared/ad-slot";
import { AdSenseLoader } from "@/components/shared/adsense-loader";
import { AD_SLOTS } from "@/lib/ads";
import { cn, readingTime } from "@/lib/utils";
import { formatViews } from "@/lib/format-views";
import { showCommentCount, showViewCount } from "@/lib/engagement";
import { ViewTracker } from "@/components/article/view-tracker";
import { isContentDegraded } from "@/lib/content/outage";
import { ServiceNotice } from "@/components/shared/service-notice";
import { WidgetBoundary } from "@/components/shared/widget-boundary";
import { formatDate, formatDateTime, toIsoOffset } from "@/lib/dates";

/**
 * Published articles are static until something changes; `revalidateTag` in
 * the CMS save path clears them the moment an editor hits Publish.
 */
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  const articles = await getArticles();
  return articles.map((a) => ({ category: a.category, slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return {};

  const bylines = await getAuthorsBySlugs(bylineSlugs(article));
  const author = bylines[0];
  const url = article.canonicalUrl
    ?? `${siteConfig.url}/article/${article.category}/${article.slug}`;
  const description = article.metaDescription || article.excerpt;
  const title = article.seoTitle || article.title;
  // Lead images are stored at 3:2; anything unusable as a card (missing,
  // SVG placeholder) is swapped for the generated OG image inside the helper.
  const image = socialImage(article.image, article.imageAlt || article.title, {
    width: 1200,
    height: 800,
  });

  return {
    title,
    description,
    authors: article.guest
      ? [{ name: article.guest.name, url: article.guest.url }]
      : bylines.length
        ? bylines.map((a) => ({ name: a.name, url: `${siteConfig.url}/author/${a.slug}` }))
        : undefined,
    keywords: article.tags,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: siteConfig.name,
      title,
      description,
      url,
      images: [image],
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt ?? article.publishedAt,
      authors: article.guest
        ? [article.guest.name]
        : bylines.length
          ? bylines.map((a) => a.name)
          : undefined,
      section: article.category,
      tags: article.tags,
    },
    twitter: twitterMetadata({
      title,
      description,
      image,
      creator: xHandle(author?.social.twitter),
    }),
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  const { category: categorySlug, slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article && isContentDegraded()) return <ServiceNotice />;
  if (!article) notFound();
  // A story whose section changed (or an old link with the wrong section)
  // moves permanently to its current address rather than 404ing.
  if (article.category !== categorySlug) {
    permanentRedirect(`/article/${article.category}/${article.slug}`);
  }

  const [bylines, featured, category, related, comments, subscriberCount, audio] = await Promise.all([
    // Lead author first, then co-authors in byline order.
    getAuthorsBySlugs(bylineSlugs(article)),
    getAuthorsBySlugs(article.featuredAuthorSlugs ?? []),
    getCategory(article.category),
    getRelatedArticles(article, 3),
    // Placeholder archive entries have no Supabase row, so this is empty for
    // them and the section renders its "be the first" state.
    getArticleComments(article.slug),
    article.guest ? 0 : getAuthorSubscriberCount(article.authorSlug),
    // Narration recorded by the "Article audio" GitHub Action; null until then.
    getArticleAudio(article),
  ]);
  const commentCount = comments.filter((c) => !c.is_deleted).length;

  const author = bylines[0];
  const guest = article.guest;
  const url = `${siteConfig.url}/article/${article.category}/${article.slug}`;
  const minutes =
    article.readingMinutes ?? readingTime(article.body.join(" ").split(/\s+/).length);

  // Shown only when an editor has marked the story as updated. `updatedAt`
  // moves on every save and view, so it says nothing to a reader.
  const displayUpdatedAt = article.displayUpdatedAt;

  return (
    <article className="content-container py-8 sm:py-10">
      <WidgetBoundary>
        <ReadingProgress targetId="article-body" />
      </WidgetBoundary>
      <WidgetBoundary>
        <ImageLightbox />
      </WidgetBoundary>
      <WidgetBoundary>
        <ViewTracker slug={article.slug} />
      </WidgetBoundary>
      <Breadcrumbs
        items={[
          ...(category ? [{ name: category.name, href: `/category/${category.slug}` }] : []),
          ...(article.subcategory
            ? [{
                name: article.subcategory.name,
                href: subcategoryHref(article.category, article.subcategory.slug),
              }]
            : []),
          { name: article.title, href: `/article/${article.category}/${article.slug}` },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            articleJsonLd(article, bylines, commentCount),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              ...(category
                ? [{ name: category.name, url: `${siteConfig.url}/category/${category.slug}` }]
                : []),
              ...(article.subcategory
                ? [{
                    name: article.subcategory.name,
                    url: `${siteConfig.url}${subcategoryHref(article.category, article.subcategory.slug)}`,
                  }]
                : []),
              { name: article.title, url },
            ]),
          ]),
        }}
      />

      {/* ---------------------------------------------------------------- */}
      {/* Headline block                                                    */}
      {/* ---------------------------------------------------------------- */}
      <header className="mx-auto max-w-3xl">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ContentTypeLabel article={article} size="md" />
          {!sectionRepeatsLabel(article.contentType, article.category) && (
            <Link href={`/category/${article.category}`} className="kicker">
              {category?.name ?? article.category}
            </Link>
          )}
          {article.subcategory && (
            <Link
              href={subcategoryHref(article.category, article.subcategory.slug)}
              className="kicker"
            >
              {article.subcategory.name}
            </Link>
          )}
        </p>

        <h1 className="mt-3 text-balance font-serif text-[2rem] font-bold leading-[1.12] sm:text-5xl">
          {article.title}
        </h1>

        {article.subtitle && (
          <p className="mt-4 text-balance font-serif text-xl leading-snug text-muted sm:text-2xl">
            {article.subtitle}
          </p>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
          <div className="flex items-start gap-3">
            {(guest || author) && (
              <>
                {/* Co-written pieces stack their portraits, lead author on top. */}
                {!guest && (
                  <div className="flex shrink-0 -space-x-3">
                    {bylines.map((a, i) => (
                      <div
                        key={a.slug}
                        className="relative h-11 w-11 overflow-hidden rounded-full bg-surface-muted ring-2 ring-background"
                        style={{ zIndex: bylines.length - i }}
                      >
                        <Image src={a.photo} alt="" fill sizes="44px" className="object-cover" />
                      </div>
                    ))}
                  </div>
                )}
                <div className={cn("text-sm", guest && "min-w-0")}>
                  {guest ? (
                    <GuestByline guest={guest} />
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="font-semibold">
                        {bylines.length > 1 && <span className="font-normal text-muted">By </span>}
                        {bylines.map((a, i) => (
                          <span key={a.slug}>
                            {i > 0 && (
                              <span className="font-normal text-muted">
                                {i === bylines.length - 1 ? " and " : ", "}
                              </span>
                            )}
                            <Link href={`/author/${a.slug}`} className="hover:text-accent">
                              {a.name}
                            </Link>
                          </span>
                        ))}
                      </span>
                      {/* Following a press office makes little sense, so partner
                          pieces get no Follow button by the byline. */}
                      {!isPartnerContent(article.contentType) && (
                        <WidgetBoundary>
                          <AuthorSubscribe
                            authorSlug={author.slug}
                            authorName={author.name}
                            subscriberCount={subscriberCount}
                            showCount={false}
                            compact
                          />
                        </WidgetBoundary>
                      )}
                    </div>
                  )}
                  <p className="text-muted">
                    <time dateTime={toIsoOffset(article.publishedAt)}>
                      {formatDate(article.publishedAt)}
                    </time>
                    {" · "}
                    {minutes} min read
                    {showViewCount(article.viewCount) && (
                      <> &middot; {formatViews(article.viewCount!)} views</>
                    )}
                  </p>
                  {displayUpdatedAt && (
                    <p className="text-muted">
                      Updated{" "}
                      <time dateTime={toIsoOffset(displayUpdatedAt)}>
                        {formatDateTime(displayUpdatedAt)}
                      </time>
                    </p>
                  )}
                  <a
                    href="#comments"
                    className="mt-1 inline-block text-xs text-muted transition-colors hover:text-accent hover:underline"
                  >
                    Jump to comments
                  </a>
                </div>
              </>
            )}
          </div>

          {/* Like sits with share rather than at the foot of the story: a
              reader decides they rate a piece well before they finish it, and
              the row is already the page's action strip. */}
          <div className="flex flex-wrap items-center gap-2">
            <WidgetBoundary>
              <LikeButton
                slug={article.slug}
                initialCount={article.likeCount ?? 0}
                compact
              />
            </WidgetBoundary>
            <a
              href="#comments"
              aria-label={
                showCommentCount(commentCount)
                  ? `Jump to comments (${commentCount})`
                  : "Comment on this article"
              }
              title="Jump to comments"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold text-muted transition-colors hover:border-brand/50 hover:text-brand"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              {showCommentCount(commentCount) ? (
                <span className="tabular-nums">{formatViews(commentCount)}</span>
              ) : (
                <span>Comment</span>
              )}
            </a>
            {audio && (
              <WidgetBoundary>
                <ListenButton audio={audio} title={article.title} />
              </WidgetBoundary>
            )}
            <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
            <WidgetBoundary>
              <ReaderControls />
            </WidgetBoundary>
            <WidgetBoundary>
              <ShareButtons url={url} title={article.title} />
            </WidgetBoundary>
          </div>
        </div>

      </header>

      {/* ---------------------------------------------------------------- */}
      {/* Lead image                                                        */}
      {/* ---------------------------------------------------------------- */}
      <figure data-zoomable className="mx-auto mt-8 max-w-4xl">
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-surface-muted">
          <Image
            src={article.image}
            alt={article.imageAlt}
            fill
            sizes="(min-width: 1024px) 900px, 100vw"
            priority
            fetchPriority="high"
            className="object-cover"
          />
        </div>
        {article.imageCaption && (
          <figcaption className="mt-2.5 text-sm leading-relaxed text-muted">
            {article.imageCaption}
          </figcaption>
        )}
      </figure>

      {/* ---------------------------------------------------------------- */}
      {/* Body                                                              */}
      {/* ---------------------------------------------------------------- */}
      {/* On wide screens the story column gets a skyscraper ad in each
          margin, pinned as the reader scrolls. The margins are empty space at
          that width anyway, so the reading column itself never shrinks. */}
      <AdSenseLoader />
      <div className="mt-10 xl:grid xl:grid-cols-[1fr_38rem_1fr] xl:gap-8">
        <div className="hidden xl:block">
          <AdSlot slot={AD_SLOTS.articleRail} variant="rail" className="sticky top-24 ml-auto w-[160px]" />
        </div>
        <div
          id="article-body"
          data-zoomable
          className={ARTICLE_PROSE_CLASS}
          // Sanitized on write in `sanitizeArticleHtml`, see lib/article-html.ts.
          dangerouslySetInnerHTML={{ __html: article.bodyHtml }}
        />
        <div className="hidden xl:block">
          <AdSlot slot={AD_SLOTS.articleRail} variant="rail" className="sticky top-24 w-[160px]" />
        </div>
      </div>

      <CorrectionNote note={article.correctionNote} date={article.correctionAt} className="mt-8" />

      {article.contentType === "opinion" && <OpinionNote categorySlug={article.category} className="mt-8" />}

      {/* The discussion follows the story directly, so a reader who wants to
          respond doesn't have to scroll past signups, ads, author cards and
          related reading to find it. */}
      <WidgetBoundary>
        <CommentSection slug={article.slug} initialComments={comments} />
      </WidgetBoundary>

      {/* The moment a reader finishes is the best time to ask. Hidden in a
          browser that has already subscribed. The bottom-of-page signup stays. */}
      <div data-print-hide className="mx-auto mt-10 max-w-[38rem]">
        <WidgetBoundary>
          <NewsletterSignup variant="inline" source="article-end" />
        </WidgetBoundary>
        <p className="mt-4">
          <Link
            href={`/letters/new?article=${encodeURIComponent(article.slug)}`}
            className="text-sm font-semibold text-accent hover:underline"
          >
            Write to the editor about this →
          </Link>
        </p>
      </div>

      {/* After the story ends, before tags and author: the one unit phones and
          tablets see, and a natural pause point on desktop too. */}
      <AdSlot slot={AD_SLOTS.articleEnd} className="mx-auto mt-10 max-w-[38rem]" />

      {/* ---------------------------------------------------------------- */}
      {/* Tags + share                                                      */}
      {/* ---------------------------------------------------------------- */}
      {article.tags.length > 0 && (
        <div className="mx-auto mt-10 flex max-w-[38rem] flex-wrap gap-2">
          {article.tags.map((t) => (
            <Link
              key={t}
              href={`/tag/${encodeURIComponent(t)}`}
              className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-brand hover:text-brand"
            >
              #{t}
            </Link>
          ))}
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Featuring: contributors tagged on the piece                       */}
      {/* ---------------------------------------------------------------- */}
      {featured.length > 0 && (
        <div className="mx-auto mt-8 max-w-[38rem]">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Featuring</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {featured.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/author/${a.slug}`}
                  className="flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 text-sm font-medium transition-colors hover:border-brand hover:text-brand"
                >
                  <span className="relative h-7 w-7 overflow-hidden rounded-full bg-surface-muted">
                    <Image src={a.photo} alt="" fill sizes="28px" className="object-cover" />
                  </span>
                  {a.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* The heart lives up in the header now; the foot of the page keeps
          share. */}
      <div className="mx-auto mt-8 flex max-w-[38rem] flex-wrap items-center justify-center gap-4 border-t border-border pt-8">
        <WidgetBoundary>
          <ShareButtons url={url} title={article.title} />
        </WidgetBoundary>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Author card                                                       */}
      {/* ---------------------------------------------------------------- */}
      {bylines.map((author, i) => (
        <aside
          key={author.slug}
          className={cn(
            "mx-auto max-w-[38rem] rounded-2xl border border-border bg-surface p-6",
            i === 0 ? "mt-12" : "mt-4"
          )}
        >
          <div className="flex items-start gap-4">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-surface-muted">
              <Image src={author.photo} alt="" fill sizes="64px" className="object-cover" />
            </div>
            <div className="min-w-0">
              <p className="kicker">{author.role}</p>
              <h2 className="mt-1 font-serif text-xl font-bold">
                <Link href={`/author/${author.slug}`} className="hover:text-accent">
                  {author.name}
                </Link>
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{author.bio}</p>
              <Link
                href={`/author/${author.slug}`}
                className="mt-3 inline-block text-sm font-semibold text-accent hover:underline"
              >
                More from {author.name.split(" ")[0]} →
              </Link>
            </div>
          </div>
        </aside>
      ))}

      {/* ---------------------------------------------------------------- */}
      {/* Related                                                           */}
      {/* ---------------------------------------------------------------- */}
      {related.length > 0 && (
        <section data-print-hide className="mx-auto mt-16 max-w-5xl border-t border-border pt-10">
          <h2 className="font-serif text-2xl font-bold">Related Reading</h2>
          <div className="mt-6 grid gap-8 sm:grid-cols-3">
            {related.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto mt-16 max-w-3xl">
        <WidgetBoundary>
          <NewsletterSignup compact source="article" />
        </WidgetBoundary>
      </div>
    </article>
  );
}
