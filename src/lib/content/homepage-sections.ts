import type { Article } from "./types";

/**
 * Which stories may fill a section block on the homepage. Pure, so it can be
 * tested without rendering the page; the rules themselves live in
 * `siteConfig.homepage`.
 */

export interface SectionBlockRules {
  /** Stories older than this many days are left out. */
  sectionMaxAgeDays: number;
  /** Sections whose block takes only the types in `newsOnlyTypes`. */
  newsOnlySections: readonly string[];
  newsOnlyTypes: readonly string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Eligible stories for one section's block, newest first as given. */
export function sectionBlockPool(
  articles: readonly Article[],
  categorySlug: string,
  rules: SectionBlockRules,
  now: number = Date.now()
): Article[] {
  const cutoff = now - rules.sectionMaxAgeDays * DAY_MS;
  const newsOnly = rules.newsOnlySections.includes(categorySlug);
  return articles.filter((a) => {
    if (a.category !== categorySlug) return false;
    const published = Date.parse(a.publishedAt);
    if (!Number.isFinite(published) || published < cutoff) return false;
    if (newsOnly && !rules.newsOnlyTypes.includes(a.contentType)) return false;
    return true;
  });
}

/** Fewer than this in the short window, and Most Read uses the longer one. */
export const MOST_READ_MIN_BEFORE_FALLBACK = 5;

/**
 * The Most Read list: press releases and excluded stories (the lead) left
 * out, the longer window used when the shorter one is thin, and the count
 * rounded down to 6 or 3 so a three-column grid never has a hole. Fewer than
 * 3 shows nothing.
 */
export function pickMostRead(
  recent: readonly Article[],
  fallback: readonly Article[],
  excludeSlugs: ReadonlySet<string>
): Article[] {
  const eligible = (list: readonly Article[]) =>
    list.filter((a) => a.contentType !== "press" && !excludeSlugs.has(a.slug));
  let pool = eligible(recent);
  if (pool.length < MOST_READ_MIN_BEFORE_FALLBACK) pool = eligible(fallback);
  const count = pool.length >= 6 ? 6 : pool.length >= 3 ? 3 : 0;
  return pool.slice(0, count);
}
