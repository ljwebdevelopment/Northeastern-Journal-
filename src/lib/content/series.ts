import type { Article, Series, SeriesWithParts } from "./types";

/**
 * Series rules, shared by the public pages and the editor. Pure, so they can
 * be tested. `articles` must always be the published list: that is what keeps
 * unpublished parts, and series with none published, away from readers.
 */

export const seriesHref = (slug: string) => `/series/${slug}`;

/** Published parts in order. A shared number falls back to publish date. */
export function partsOf(seriesId: string, articles: readonly Article[]): Article[] {
  return articles
    .filter((a) => a.series?.id === seriesId)
    .sort(
      (a, b) =>
        a.series!.part - b.series!.part || +new Date(a.publishedAt) - +new Date(b.publishedAt)
    );
}

/** Every series with at least one published part, the latest activity first. */
export function liveSeries(
  series: readonly Series[],
  articles: readonly Article[]
): SeriesWithParts[] {
  const latest = (s: SeriesWithParts) => Math.max(...s.parts.map((a) => +new Date(a.publishedAt)));
  return series
    .map((s) => ({ ...s, parts: partsOf(s.id, articles) }))
    .filter((s) => s.parts.length > 0)
    .sort((a, b) => latest(b) - latest(a));
}

/**
 * "Part 1", or "Part 1 of 8" when a number of parts is planned. A series that
 * has outgrown its plan drops the total rather than claim "Part 9 of 8".
 */
export function partLabel(part: number, planned?: number | null): string {
  return planned && part <= planned ? `Part ${part} of ${planned}` : `Part ${part}`;
}

/** "3 of 8 parts published · Ongoing" */
export function seriesProgress(s: SeriesWithParts): string {
  // Counted by number, so two articles sharing a number are one part.
  const count = new Set(s.parts.map((a) => a.series!.part)).size;
  const parts =
    s.plannedParts && count <= s.plannedParts
      ? `${count} of ${s.plannedParts} parts published`
      : `${count} part${count === 1 ? "" : "s"} published`;
  return `${parts} · ${s.status === "complete" ? "Complete" : "Ongoing"}`;
}

/** The cover, or the first part's photo when none was uploaded. */
export function seriesCover(s: SeriesWithParts): { src: string; alt: string } | undefined {
  if (s.cover) return { src: s.cover, alt: s.coverAlt };
  // Articles without a photo carry the logo, which makes a poor cover.
  const first = s.parts.find((a) => !a.image.endsWith(".svg"));
  return first && { src: first.image, alt: first.imageAlt };
}

/** The parts either side of an article in its series. */
export function neighbours(article: Article, parts: readonly Article[]) {
  const i = parts.findIndex((a) => a.slug === article.slug);
  return {
    previous: i > 0 ? parts[i - 1] : undefined,
    next: i >= 0 && i < parts.length - 1 ? parts[i + 1] : undefined,
  };
}

// --- Editor -----------------------------------------------------------------

/** One article already in a series, whatever its status. */
export interface UsedPart {
  seriesId: string;
  part: number;
  articleId: string;
  title: string;
}

/** One past the highest number in use, drafts included. */
export function nextPart(seriesId: string, used: readonly UsedPart[], articleId?: string): number {
  return (
    Math.max(
      0,
      ...used.filter((u) => u.seriesId === seriesId && u.articleId !== articleId).map((u) => u.part)
    ) + 1
  );
}

/** Other articles already using this number in this series. */
export function partConflicts(
  seriesId: string,
  part: number,
  used: readonly UsedPart[],
  articleId?: string
): UsedPart[] {
  return used.filter(
    (u) => u.seriesId === seriesId && u.part === part && u.articleId !== articleId
  );
}

/** A whole number from 1 to 999, or null. */
export function parsePart(raw: string): number | null {
  if (!/^\d{1,3}$/.test(raw.trim())) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}
