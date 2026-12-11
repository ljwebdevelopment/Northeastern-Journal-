import Image from "next/image";
import Link from "next/link";
import type { Article } from "@/lib/content/types";
import { categories } from "@/lib/content/data";
import { cn, formatDate } from "@/lib/utils";

/**
 * Story blocks for the newspaper-style front page.
 *
 * One component, several weights: the size of the headline is the only signal
 * of importance a reader needs, so the variants differ mainly in type scale
 * and in how much of the story (deck, image, excerpt) they carry.
 *
 * The headline is the link. Images link too, but are taken out of the tab
 * order and hidden from screen readers, so each story is one tab stop and is
 * announced once.
 */

const categoryName = (slug: string) =>
  categories.find((c) => c.slug === slug)?.name ?? slug;

export const storyHref = (article: Article) => `/article/${article.category}/${article.slug}`;

/** Underline on hover and keyboard focus: quiet, but unmistakably a link. */
export const headlineLink =
  "decoration-1 underline-offset-[5px] hover:underline focus-visible:underline";

export type StoryVariant = "lead" | "secondary" | "brief" | "headline";

export function FrontPageStory({
  article,
  byline,
  variant,
  showImage = variant === "lead" || variant === "secondary",
  showKicker = true,
  priority = false,
  className,
}: {
  article: Article;
  /** Pre-resolved author names, e.g. "Jane Doe and John Roe". */
  byline?: string;
  variant: StoryVariant;
  showImage?: boolean;
  showKicker?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const href = storyHref(article);
  const Heading = variant === "lead" ? "h2" : "h3";
  const deck = variant === "lead" ? article.subtitle || article.excerpt : article.excerpt;

  const image = showImage && article.image && (
    <figure className={cn(variant === "lead" ? "mt-5" : "mb-3")}>
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={cn(
          "relative block aspect-[3/2] overflow-hidden bg-surface-muted",
          // Full-width on tablets; a wider crop keeps it from filling the screen.
          variant === "lead" && "md:aspect-[16/9] lg:aspect-[3/2]"
        )}
      >
        <Image
          src={article.image}
          alt={article.imageAlt}
          fill
          priority={priority}
          sizes={
            variant === "lead"
              ? "(min-width: 1024px) 640px, 100vw"
              : "(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
          }
          className="object-cover"
        />
      </Link>
      {variant === "lead" && article.imageCaption && (
        <figcaption className="mt-2 text-xs leading-snug text-muted">
          {article.imageCaption}
        </figcaption>
      )}
    </figure>
  );

  return (
    <article className={cn("min-w-0", className)}>
      {variant !== "lead" && image}

      {showKicker && (
        <p className="mb-1.5 font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
          {categoryName(article.category)}
        </p>
      )}

      <Heading
        className={cn(
          "text-balance font-serif font-bold text-foreground",
          variant === "lead" && "text-3xl leading-[1.08] sm:text-4xl lg:text-[2.75rem]",
          variant === "secondary" && "text-xl leading-snug sm:text-[1.375rem]",
          variant === "brief" && "text-lg leading-snug",
          variant === "headline" && "text-base leading-snug"
        )}
      >
        <Link href={href} className={headlineLink}>
          {article.title}
        </Link>
      </Heading>

      {variant !== "headline" && deck && (
        <p
          className={cn(
            "mt-2 font-serif text-foreground/80",
            variant === "lead" && "text-lg leading-relaxed sm:text-xl",
            variant === "secondary" && "line-clamp-3 text-[0.95rem] leading-relaxed",
            variant === "brief" && "line-clamp-3 text-sm leading-relaxed"
          )}
        >
          {deck}
        </p>
      )}

      <StoryMeta article={article} byline={byline} showReadTime={variant === "lead"} />

      {variant === "lead" && image}
    </article>
  );
}

/** Byline and date, in small sans so it never competes with the headline. */
export function StoryMeta({
  article,
  byline,
  showReadTime = false,
}: {
  article: Article;
  byline?: string;
  /** Only where there's room; in narrow columns it just adds a wrapped line. */
  showReadTime?: boolean;
}) {
  return (
    <p className="mt-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
      {byline && <span className="text-foreground/75">By {byline}</span>}
      {byline && <span aria-hidden="true"> · </span>}
      <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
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
 * The ruled label that opens a column or a section band. A heavy rule above
 * and the name in small caps, linking to the section when there is one.
 */
export function ColumnHead({
  title,
  href,
  id,
  as: Tag = "h2",
  className,
}: {
  title: string;
  href?: string;
  /** For a section's aria-labelledby. */
  id?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-4 flex items-baseline justify-between gap-4 border-t-2 border-foreground pt-2",
        className
      )}
    >
      <Tag id={id} className="font-sans text-xs font-bold uppercase tracking-[0.16em] text-foreground">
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
          className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-muted hover:text-accent hover:underline"
          aria-label={`More in ${title}`}
        >
          More &rsaquo;
        </Link>
      )}
    </div>
  );
}
