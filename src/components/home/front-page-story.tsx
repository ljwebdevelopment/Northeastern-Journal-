import Image from "next/image";
import Link from "next/link";
import type { Article } from "@/lib/content/types";
import { categories } from "@/lib/content/data";
import { cn } from "@/lib/utils";
import { formatDate, toIsoOffset } from "@/lib/dates";
import { ContentTypeLabel } from "@/components/article/content-type-label";
import { sectionRepeatsLabel } from "@/lib/content/content-type";

/**
 * Story blocks for the newspaper-style front page.
 *
 * One component, several weights: headline size is the main signal of
 * importance, and the variants differ in type scale and in how much of the
 * story (deck, picture, excerpt) they carry.
 *
 * The headline is the link. Pictures link too, but are taken out of the tab
 * order and hidden from screen readers, so each story is one tab stop and is
 * announced once.
 */

export const categoryName = (slug: string) =>
  categories.find((c) => c.slug === slug)?.name ?? slug;

export const storyHref = (article: Article) => `/article/${article.category}/${article.slug}`;

/** Underline on hover and keyboard focus: quiet, but unmistakably a link. */
export const headlineLink =
  "decoration-[1.5px] underline-offset-[5px] hover:underline focus-visible:underline";

/** Kicker: the red section label over a headline. */
export const kickerClass =
  "font-sans text-[11px] font-extrabold uppercase tracking-[0.12em] text-accent";

/**
 * The Supabase source substitutes the site monogram when a story has no
 * featured image. That's a stand-in, not a cover, so treat it as missing.
 */
const NO_IMAGE = new Set(["", "/logo-mark.svg"]);
export const hasCover = (article: Article) => !NO_IMAGE.has(article.image?.trim() ?? "");

/**
 * The story's own excerpt, or failing that the first sentence of its body —
 * never boilerplate, so no two cards say the same thing.
 */
export function storyDeck(article: Article): string {
  const excerpt = article.excerpt?.trim();
  if (excerpt) return excerpt;
  const first = article.body?.find((p) => p.trim())?.trim() ?? "";
  const sentence = first.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? first;
  return sentence.length > 220 ? `${sentence.slice(0, 217).trimEnd()}…` : sentence;
}

/**
 * The story's cover picture at a fixed aspect ratio, cropped to fill. With no
 * cover it falls back to a solid block in the masthead red carrying the
 * section name, so the grid never shows an empty box.
 *
 * While a real picture is still downloading, the frame is a pale neutral
 * rather than that red: on a slow phone a column of solid red slabs reads as
 * missing content, where a pale frame reads as a picture on its way.
 *
 * Square thumbnails load straight away rather than lazily. They are a few
 * kilobytes each, and lazy loading meant they only started downloading as
 * the reader scrolled to them, so on a slow connection each one was still a
 * blank square on arrival. `fetchPriority="low"` keeps them from competing
 * with the lead picture.
 */
export function StoryImage({
  article,
  ratio,
  sizes,
  priority = false,
  className,
}: {
  article: Article;
  ratio: "3/2" | "16/9" | "1/1";
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const small = ratio === "1/1";
  const cover = hasCover(article);

  return (
    <Link
      href={storyHref(article)}
      tabIndex={-1}
      aria-hidden="true"
      className={cn(
        "relative block overflow-hidden",
        cover ? "bg-surface-muted" : "bg-brand",
        small ? "aspect-square" : ratio === "16/9" ? "aspect-video" : "aspect-[3/2]",
        className
      )}
    >
      {cover ? (
        <Image
          src={article.image}
          alt={article.imageAlt || article.title}
          fill
          sizes={sizes}
          priority={priority}
          {...(small && !priority ? { loading: "eager" as const, fetchPriority: "low" as const } : null)}
          className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
        />
      ) : (
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center p-2 text-center font-sans font-extrabold uppercase text-brand-foreground",
            small ? "text-[8px] leading-tight tracking-[0.08em]" : "text-xs tracking-[0.18em]"
          )}
        >
          {categoryName(article.category)}
        </span>
      )}
    </Link>
  );
}

export type StoryVariant = "lead" | "secondary" | "brief";

export function FrontPageStory({
  article,
  byline,
  variant,
  showKicker = true,
  label,
  priority = false,
  className,
}: {
  article: Article;
  /** Pre-resolved author names, e.g. "Jane Doe and John Roe". */
  byline?: string;
  variant: StoryVariant;
  showKicker?: boolean;
  /** A tag beside the kicker, e.g. "Top Story". Lead only, sparingly. */
  label?: string;
  priority?: boolean;
  className?: string;
}) {
  const Heading = variant === "lead" ? "h2" : "h3";
  const deck =
    variant === "lead" ? article.subtitle?.trim() || storyDeck(article) : storyDeck(article);

  const lead = variant === "lead";

  // The lead puts its words first: on a phone the headline used to sit below
  // a full-width picture, and at 1280x800 it fell below the fold entirely.
  // Order: label, headline, deck, then the picture with its caption, then the
  // byline — except on desktop, where the byline moves up under the deck
  // (`lg:order-last` on the figure) so the whole text block reads together.
  const leadFigure = lead && (
    <figure className="mt-4 lg:order-last lg:mt-5">
      <StoryImage
        article={article}
        ratio="16/9"
        priority={priority}
        sizes="(min-width: 1280px) 720px, (min-width: 1024px) 60vw, 100vw"
      />
      {article.imageCaption && (
        <figcaption className="mt-2 text-xs leading-snug text-muted">
          {article.imageCaption}
        </figcaption>
      )}
    </figure>
  );

  return (
    <article className={cn("group min-w-0", lead && "flex flex-col", className)}>
      {!lead && (
        <StoryImage
          article={article}
          ratio="3/2"
          className="mb-3"
          sizes={
            variant === "secondary"
              ? "(min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw"
              : "(min-width: 1024px) 240px, (min-width: 768px) 45vw, 100vw"
          }
        />
      )}

      <p className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {label && (
          <span className="bg-brand px-1.5 py-0.5 font-sans text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-foreground">
            {label}
          </span>
        )}
        <ContentTypeLabel article={article} />
        {showKicker && !sectionRepeatsLabel(article.contentType, article.category) && <span className={kickerClass}>{categoryName(article.category)}</span>}
      </p>

      <Heading
        className={cn(
          "font-serif text-foreground",
          // A balanced lead wraps into short, ragged lines; let it fill.
          variant === "lead" ? "text-pretty" : "text-balance",
          variant === "lead" &&
            "text-[2.4rem] font-black leading-[1.0] tracking-[-0.02em] sm:text-[3.25rem] lg:text-[3.85rem]",
          variant === "secondary" && "text-[1.4rem] font-bold leading-[1.15] sm:text-2xl",
          variant === "brief" && "text-[1.05rem] font-bold leading-snug"
        )}
      >
        <Link href={storyHref(article)} className={headlineLink}>
          {article.title}
        </Link>
      </Heading>

      {deck && (
        <p
          className={cn(
            "font-serif text-foreground/80",
            variant === "lead" && "mt-3 text-lg leading-relaxed sm:text-xl",
            variant === "secondary" && "mt-2 line-clamp-3 text-[0.95rem] leading-relaxed",
            variant === "brief" && "mt-1.5 line-clamp-2 text-sm leading-relaxed"
          )}
        >
          {deck}
        </p>
      )}

      {leadFigure}

      <StoryMeta
        article={article}
        byline={byline}
        showReadTime={lead}
        className={lead ? "mt-3" : undefined}
      />
    </article>
  );
}

/**
 * A headline with a small square thumbnail to its right — for the Opinion,
 * Latest and Most Read lists and the extra stories in a section band.
 */
export function ThumbStory({
  article,
  above,
  meta,
  className,
}: {
  article: Article;
  /** Small text beside the content-type label over the headline: an author, a time. */
  above?: React.ReactNode;
  /** Small line under the headline. */
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <article className={cn("group flex items-start gap-3", className)}>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ContentTypeLabel article={article} />
          {above}
        </div>
        <h3 className="font-serif text-base font-bold leading-snug text-foreground">
          <Link href={storyHref(article)} className={headlineLink}>
            {article.title}
          </Link>
        </h3>
        {meta}
      </div>
      <StoryImage article={article} ratio="1/1" sizes="80px" className="w-16 shrink-0 sm:w-[4.5rem]" />
    </article>
  );
}

/** Byline and date, in small sans so it never competes with the headline. */
export function StoryMeta({
  article,
  byline,
  showReadTime = false,
  className,
}: {
  article: Article;
  byline?: string;
  /** Only where there's room; in narrow columns it just adds a wrapped line. */
  showReadTime?: boolean;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mt-2 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted",
        className
      )}
    >
      {byline && <span className="text-foreground/80">By {byline}</span>}
      {byline && <span aria-hidden="true"> · </span>}
      <time dateTime={toIsoOffset(article.publishedAt)}>{formatDate(article.publishedAt)}</time>
      {showReadTime && article.readingMinutes ? (
        <>
          <span aria-hidden="true"> · </span>
          {article.readingMinutes} min read
        </>
      ) : null}
    </p>
  );
}

/**
 * The label that opens a column or a section band: a heavy double rule, as a
 * Sunday paper opens its sections, and the name in bold small caps, linking
 * to the section when there is one. A section band can carry its letter
 * ("Section B"), set in a black box before the name.
 */
export function ColumnHead({
  title,
  href,
  id,
  as: Tag = "h2",
  section,
  className,
}: {
  title: string;
  /** Sunday-paper section letter, e.g. "B". */
  section?: string;
  href?: string;
  /** For a section's aria-labelledby. */
  id?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-4 flex items-center justify-between gap-4 border-t-[5px] border-double border-foreground pt-2",
        className
      )}
    >
      <Tag
        id={id}
        className="flex items-center gap-2.5 font-sans text-[13px] font-extrabold uppercase tracking-[0.16em] text-foreground"
      >
        {section && (
          <span className="inline-flex items-center gap-1.5">
            <span className="sr-only">Section {section}:</span>
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center bg-foreground font-serif text-lg font-bold leading-none tracking-normal text-background"
            >
              {section}
            </span>
          </span>
        )}
        {href ? (
          <Link href={href} className={headlineLink}>
            {title}
          </Link>
        ) : (
          title
        )}
      </Tag>
      {href && (
        <Link
          href={href}
          className="font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-muted hover:text-accent hover:underline"
          aria-label={`More in ${title}`}
        >
          More &rsaquo;
        </Link>
      )}
    </div>
  );
}
