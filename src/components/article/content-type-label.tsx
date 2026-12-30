import Link from "next/link";
import type { Article } from "@/lib/content/types";
import { PARTNER_LABEL, contentTypeLabel } from "@/lib/content/content-type";
import { cn } from "@/lib/utils";

/**
 * The News / Opinion / "From our partners" label on every story.
 *
 * Same small caps as the red section kicker, but each type reads differently
 * at a glance, in colour and in shape:
 *   News               plain dark text, the paper's own reporting
 *   Opinion            a solid dark chip
 *   From our partners  an outlined box, then the organization's name:
 *                      material a partner institution supplied
 */
export function ContentTypeLabel({
  article,
  size = "sm",
  tone = "default",
  className,
}: {
  article: Pick<Article, "contentType" | "contentSource">;
  /** "md" matches `.kicker` on the article page; "sm" the front-page kickers. */
  size?: "sm" | "md";
  /** "inverted" for text set on a photograph. */
  tone?: "default" | "inverted";
  className?: string;
}) {
  const type = article.contentType;
  const inverted = tone === "inverted";
  const textSize = size === "md" ? "text-xs tracking-[0.1em]" : "text-[11px] tracking-[0.12em]";

  if (type === "press") {
    const source = article.contentSource?.trim();
    return (
      <span
        data-content-type={type}
        className={cn(
          "inline-flex flex-wrap items-center gap-x-2 gap-y-1 font-sans font-extrabold uppercase leading-none",
          textSize,
          className
        )}
      >
        <PartnerBadge inverted={inverted} />
        {source && (
          <>
            {/* Keeps the two apart when read as text or aloud. */}
            <span className="sr-only">, </span>
            <span className={inverted ? "text-white" : "text-muted"}>{source}</span>
          </>
        )}
      </span>
    );
  }

  return (
    <span
      data-content-type={type}
      className={cn(
        "inline-block font-sans font-extrabold uppercase leading-none",
        textSize,
        type === "news" && (inverted ? "text-white" : "text-foreground"),
        type === "opinion" &&
          (inverted ? "bg-white px-1.5 py-[3px] text-black" : "bg-foreground px-1.5 py-[3px] text-background"),
        className
      )}
    >
      {contentTypeLabel(type, article.contentSource)}
    </span>
  );
}

/**
 * The "From our partners" box on its own, for lists that set their own
 * kicker (author work lists, newsletter archive pages). Inherits the
 * surrounding text size.
 */
export function PartnerBadge({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block border px-1.5 py-[2px] font-sans font-extrabold uppercase leading-none",
        inverted ? "border-white/80 text-white" : "border-foreground/70 text-foreground",
        className
      )}
    >
      {PARTNER_LABEL}
    </span>
  );
}

/**
 * Closes every opinion piece, linking to the Journal's standards. Faith
 * essays get a fuller note: readers of every belief should know the Journal
 * is independent and that a columnist's faith is not the paper's position.
 */
export function OpinionNote({
  categorySlug,
  plural = false,
  className,
}: {
  categorySlug?: string | null;
  /** Two answers: the views belong to two authors. */
  plural?: boolean;
  className?: string;
}) {
  const faith = categorySlug === "faith";
  const whose = plural ? "authors\u2019" : "author\u2019s";
  return (
    <p
      className={cn(
        "mx-auto max-w-[38rem] border-t border-border pt-4 font-serif text-base italic text-muted",
        className
      )}
    >
      <Link href="/standards" className="underline decoration-1 underline-offset-4 hover:text-accent">
        {faith
          ? `This is an opinion piece. The Northeastern Journal is an independent publication that respects all religions. Views expressed here are the ${whose} own and do not necessarily reflect those of the Northeastern Journal.`
          : `This is an opinion piece. Views are the ${whose} own.`}
      </Link>
    </p>
  );
}
