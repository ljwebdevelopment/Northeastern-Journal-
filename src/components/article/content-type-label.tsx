import Link from "next/link";
import type { Article } from "@/lib/content/types";
import { contentTypeLabel } from "@/lib/content/content-type";
import { cn } from "@/lib/utils";

/**
 * The News / Opinion / "From <organization>" label on every story.
 *
 * Same small caps as the red section kicker, but each type reads differently
 * at a glance, in colour and in shape:
 *   News     plain dark text, the paper's own reporting
 *   Opinion  a solid dark chip
 *   From …   an outlined grey box: material the Journal didn't write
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
  return (
    <span
      data-content-type={type}
      className={cn(
        "inline-block font-sans font-extrabold uppercase leading-none",
        size === "md" ? "text-xs tracking-[0.1em]" : "text-[11px] tracking-[0.12em]",
        type === "news" && (inverted ? "text-white" : "text-foreground"),
        type === "opinion" &&
          (inverted ? "bg-white px-1.5 py-[3px] text-black" : "bg-foreground px-1.5 py-[3px] text-background"),
        type === "press" &&
          (inverted
            ? "border border-white/80 px-1.5 py-[2px] text-white"
            : "border border-muted px-1.5 py-[2px] text-muted"),
        className
      )}
    >
      {contentTypeLabel(type, article.contentSource)}
    </span>
  );
}

const FAITH_NOTE =
  "This is an opinion piece. The Northeastern Journal is an independent publication that respects all religions. Views expressed here are the author\u2019s own and do not necessarily reflect those of the Northeastern Journal.";

/**
 * Opens a faith essay with the same note that closes it, set small and quiet
 * above the first paragraph so a reader knows where the piece stands before
 * reading it, without it competing with the headline. Renders nothing for
 * other sections.
 */
export function FaithNoteTop({
  categorySlug,
  className,
}: {
  categorySlug?: string | null;
  className?: string;
}) {
  if (categorySlug !== "faith") return null;
  return (
    <p
      className={cn(
        "mx-auto max-w-[38rem] font-serif text-sm italic leading-relaxed text-muted",
        className
      )}
    >
      <Link
        href="/standards"
        className="decoration-1 underline-offset-4 hover:text-accent hover:underline"
      >
        {FAITH_NOTE}
      </Link>
    </p>
  );
}

/**
 * Closes every opinion piece, linking to the Journal's standards. Faith
 * essays get a fuller note: readers of every belief should know the Journal
 * is independent and that a columnist's faith is not the paper's position.
 */
export function OpinionNote({
  categorySlug,
  className,
}: {
  categorySlug?: string | null;
  className?: string;
}) {
  const faith = categorySlug === "faith";
  return (
    <p
      className={cn(
        "mx-auto max-w-[38rem] border-t border-border pt-4 font-serif text-base italic text-muted",
        className
      )}
    >
      <Link href="/standards" className="underline decoration-1 underline-offset-4 hover:text-accent">
        {faith
          ? FAITH_NOTE
          : "This is an opinion piece. Views are the author\u2019s own."}
      </Link>
    </p>
  );
}
