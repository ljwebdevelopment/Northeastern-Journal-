import type { Article } from "./types";

/**
 * "See our work" on /contribute: recent pieces by contributors, so a would-be
 * writer sees what a byline here looks like. No "@/" imports, so the tests
 * can load this file directly.
 */

/** Bylines that aren't outside contributors: the co-founders and the house byline. */
export const NOT_CONTRIBUTORS = new Set(["cheryl-leeds", "luke-johnson", "northeastern-journal-staff"]);

/**
 * The newest piece from each contributor, newest first, at most `max`.
 * Press releases and republished guest pieces are left out, and so is anything with a co-founder or the
 * house byline on it. One piece per writer keeps a prolific contributor from
 * filling the list.
 */
export function contributorWork(articles: readonly Article[], max: number): Article[] {
  const seen = new Set<string>();
  const picked: Article[] = [];
  const newestFirst = [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  for (const a of newestFirst) {
    if (picked.length >= max) break;
    if (a.contentType === "press" || a.guest) continue;
    const bylines = [a.authorSlug, ...(a.coAuthorSlugs ?? [])];
    if (bylines.some((s) => NOT_CONTRIBUTORS.has(s))) continue;
    if (seen.has(a.authorSlug)) continue;
    seen.add(a.authorSlug);
    picked.push(a);
  }
  return picked;
}
