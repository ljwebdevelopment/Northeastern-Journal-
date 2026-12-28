import type { Article } from "./types";

/**
 * What runs under a finished article: which tags to show, and what to read
 * next. No "@/" imports, so the tests can load this file directly.
 */

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * The tags without any that only repeat a byline ("douglas-vandergraph" on a
 * piece by Douglas Vandergraph). Display only: the article keeps every tag,
 * and so do its metadata and tag pages. `bylines` takes names or author slugs.
 */
export function tagsWithoutBylines(
  tags: readonly string[],
  bylines: readonly (string | undefined)[]
): string[] {
  const names = new Set(bylines.map((b) => slugify(b ?? "")).filter(Boolean));
  return tags.filter((t) => !names.has(slugify(t)));
}

const bylinesOf = (a: Article) => [a.authorSlug, ...(a.coAuthorSlugs ?? [])].filter(Boolean);

/**
 * Up to `limit` other articles: most shared tags first, then the same author,
 * then the most recent.
 *
 * A tag that is just the writer's name doesn't count as a shared topic.
 * Otherwise everything by that writer would outrank pieces on the subject.
 * `articles` must already be limited to what readers may see.
 */
export function pickKeepReading(
  article: Article,
  articles: readonly Article[],
  limit = 3
): Article[] {
  const topics = new Set(
    tagsWithoutBylines(article.tags, [...bylinesOf(article), article.guest?.name])
  );
  // Guest pieces have no author slug, which must not count as a shared byline.
  const authors = new Set(bylinesOf(article));

  return articles
    .filter((a) => a.slug !== article.slug)
    .map((a) => ({
      article: a,
      sharedTags: new Set(a.tags.filter((t) => topics.has(t))).size,
      sameAuthor: Number(bylinesOf(a).some((s) => authors.has(s))),
      time: +new Date(a.publishedAt),
    }))
    .sort(
      (a, b) =>
        b.sharedTags - a.sharedTags || b.sameAuthor - a.sameAuthor || b.time - a.time
    )
    .slice(0, limit)
    .map((entry) => entry.article);
}
