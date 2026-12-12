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
