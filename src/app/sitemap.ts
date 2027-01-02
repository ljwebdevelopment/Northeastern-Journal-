import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";
import {
  getArticles,
  getAuthors,
  getBooks,
  getCategories,
  getLiveSubcategories,
  getConversations,
  getNewsletterIssues,
  getSeries,
  getTags,
  getVideos,
} from "@/lib/content/api";
import { subcategoryHref } from "@/lib/content/subcategories";
import { seriesHref } from "@/lib/content/series";
import { toIsoOffset } from "@/lib/dates";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, authors, categories, books, videos, conversations, issues, tags, subcategories, series] =
    await Promise.all([
      getArticles(),
      getAuthors(),
      getCategories(),
      getBooks(),
      getVideos(),
      getConversations(),
      getNewsletterIssues(),
      getTags(),
      getLiveSubcategories(),
      getSeries(),
    ]);

  // Only list collections that have something in them; the pages 404 when
  // empty, and a sitemap entry pointing at a 404 is a crawl error.
  const collectionRoutes: MetadataRoute.Sitemap = [
    ...(series.length > 0
      ? [{ url: `${siteConfig.url}/series`, changeFrequency: "weekly" as const, priority: 0.7 }]
      : []),
    ...(books.length > 0
      ? [{ url: `${siteConfig.url}/books`, changeFrequency: "weekly" as const, priority: 0.7 }]
      : []),
    ...(videos.length > 0
      ? [{ url: `${siteConfig.url}/videos`, changeFrequency: "weekly" as const, priority: 0.7 }]
      : []),
    ...(conversations.length > 0
      ? [{ url: `${siteConfig.url}/conversations`, changeFrequency: "weekly" as const, priority: 0.8 }]
      : []),
    ...(issues.length > 0
      ? [{ url: `${siteConfig.url}/newsletter/archive`, changeFrequency: "weekly" as const, priority: 0.5 }]
      : []),
  ];

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteConfig.url, changeFrequency: "hourly", priority: 1 },
    { url: `${siteConfig.url}/about`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteConfig.url}/authors`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteConfig.url}/contribute`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteConfig.url}/advertise`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteConfig.url}/donate`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteConfig.url}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteConfig.url}/standards`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteConfig.url}/cherokee-nana`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteConfig.url}/newsletter`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteConfig.url}/subscribe`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteConfig.url}/corrections`, changeFrequency: "weekly", priority: 0.4 },
    { url: `${siteConfig.url}/search`, changeFrequency: "monthly", priority: 0.3 },
    ...(tags.length > 0
      ? [{ url: `${siteConfig.url}/tag`, changeFrequency: "weekly" as const, priority: 0.4 }]
      : []),
  ];

  // Category pages 404 while empty, so only list the ones with articles.
  const usedCategories = new Set(articles.map((a) => a.category));

  // Most recent publish date per category/author, so the sitemap gives
  // crawlers an accurate freshness signal instead of no date at all.
  // Compared as instants, not strings: stored timestamps don't all share one
  // format or offset, so a string comparison can pick the older of two.
  const latestByCategory = new Map<string, number>();
  const latestByAuthor = new Map<string, number>();
  for (const a of articles) {
    const date = +new Date(a.updatedAt ?? a.publishedAt);
    if (Number.isNaN(date)) continue;
    if (date > (latestByCategory.get(a.category) ?? -Infinity)) {
      latestByCategory.set(a.category, date);
    }
    for (const slug of [a.authorSlug, ...(a.coAuthorSlugs ?? [])]) {
      if (date > (latestByAuthor.get(slug) ?? -Infinity)) {
        latestByAuthor.set(slug, date);
      }
    }
  }
  const lastModified = (ms: number | undefined) =>
    ms === undefined ? undefined : toIsoOffset(ms);

  const latestIn = (category: string, subcategory: string) =>
    articles.reduce<number | undefined>((latest, a) => {
      if (a.category !== category || a.subcategory?.slug !== subcategory) return latest;
      const date = +new Date(a.updatedAt ?? a.publishedAt);
      return Number.isNaN(date) ? latest : Math.max(latest ?? date, date);
    }, undefined);

  return [
    ...staticRoutes,
    ...collectionRoutes,
    ...categories
      .filter((c) => usedCategories.has(c.slug))
      .map((c) => ({
        url: `${siteConfig.url}/category/${c.slug}`,
        lastModified: lastModified(latestByCategory.get(c.slug)),
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
    ...subcategories.map((s) => ({
      url: `${siteConfig.url}${subcategoryHref(s.category, s.slug)}`,
      lastModified: lastModified(latestIn(s.category, s.slug)),
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    ...authors.map((a) => ({
      url: `${siteConfig.url}/author/${a.slug}`,
      lastModified: lastModified(latestByAuthor.get(a.slug)),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    // A tag used once is a page with one story on it — thin, and not worth a
    // crawl budget. Two is the threshold at which it becomes a real index.
    ...tags
      .filter((t) => t.count > 1)
      .map((t) => ({
        url: `${siteConfig.url}/tag/${encodeURIComponent(t.slug)}`,
        changeFrequency: "weekly" as const,
        priority: 0.4,
      })),
    ...articles
      .map((a) => ({
        url: `${siteConfig.url}/article/${a.category}/${a.slug}`,
        lastModified: toIsoOffset(a.updatedAt ?? a.publishedAt),
        changeFrequency: "monthly" as const,
        priority: 0.8,
        images: [a.image],
      })),
    ...series.map((s) => ({
      url: `${siteConfig.url}${seriesHref(s.slug)}`,
      lastModified: lastModified(
        Math.max(...s.parts.map((a) => +new Date(a.updatedAt ?? a.publishedAt)))
      ),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...books.map((b) => ({
      url: `${siteConfig.url}/books/${b.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
      images: [b.cover],
    })),
    ...videos.map((v) => ({
      url: `${siteConfig.url}/videos/${v.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...conversations.map((c) => ({
      url: `${siteConfig.url}/conversations/${c.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...issues.map((i) => ({
      url: `${siteConfig.url}/newsletter/${i.slug}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
