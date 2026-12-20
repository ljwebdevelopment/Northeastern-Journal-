import { getArticles } from "@/lib/content/api";
import { siteConfig } from "@/lib/site-config";
import { toIsoOffset } from "@/lib/dates";
import { isPartnerContent } from "@/lib/content/content-type";

/**
 * Google News sitemap: the newsroom's own stories from the last two days,
 * which is all Google News reads from it. Partner material (press releases)
 * is left out; it isn't our reporting. Listed in robots.txt next to the
 * main sitemap. Format: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 */
export const revalidate = 300;

const WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const cutoff = Date.now() - WINDOW_MS;
  const recent = (await getArticles())
    .filter((a) => !isPartnerContent(a.contentType) && +new Date(a.publishedAt) >= cutoff)
    .slice(0, 1000);

  const urls = recent
    .map(
      (a) => `
  <url>
    <loc>${siteConfig.url}/article/${a.category}/${a.slug}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(siteConfig.name)}</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${toIsoOffset(a.publishedAt)}</news:publication_date>
      <news:title>${escapeXml(a.title)}</news:title>
    </news:news>
  </url>`
    )
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls}
</urlset>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
