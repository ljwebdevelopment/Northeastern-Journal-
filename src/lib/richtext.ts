/**
 * Rich-text helpers shared by the editor, the save path, and the renderer.
 *
 * Article bodies are stored as HTML and cleaned on the way into the database
 * by `sanitizeArticleHtml` in `lib/article-html.ts` (server side only).
 */

/** Plain text with tags removed and entities decoded — for excerpts and feeds. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|figcaption|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Paragraph array, for RSS/search/JSON-LD which prefer plain blocks. */
export function htmlToParagraphs(html: string): string[] {
  return htmlToText(html)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/** 220 wpm, rounded, minimum 1 — the same figure the editor previews. */
export function readingMinutesFor(html: string): number {
  return Math.max(1, Math.round(countWords(htmlToText(html)) / 220));
}

/** Auto-excerpt used when an editor leaves the excerpt field blank. */
export function autoExcerpt(html: string, maxChars = 200): string {
  const text = htmlToText(html).replace(/\s+/g, " ");
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 80 ? lastSpace : maxChars).trimEnd()}…`;
}

/**
 * URL-safe slug. Used for auto-generating article slugs from titles and for
 * normalizing tag names.
 */
export function slugify(input: string): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return truncateSlug(slug, SLUG_MAX_CHARS);
}

const SLUG_MAX_CHARS = 80;

/**
 * Shortens a slug to `max` characters at a word (hyphen) boundary, so URLs
 * don't end mid-word ("-criminal-ju"). Slugs already within the limit are
 * returned untouched, which is what keeps existing articles' saved slugs
 * (all 80 characters or fewer) stable when they are re-saved. A single word
 * longer than the limit is still cut hard.
 */
function truncateSlug(slug: string, max: number): string {
  if (slug.length <= max) return slug;
  // The character just past the limit being a hyphen means the cut already
  // lands between words.
  if (slug[max] === "-") return slug.slice(0, max);
  const cut = slug.slice(0, max);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > 0 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/, "");
}
