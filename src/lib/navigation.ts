import "server-only";

/**
 * Navigation is built from what the newsroom has actually published.
 *
 * A section with nothing in it is not a page worth linking to, so it stays
 * out of the header and footer until an article lands in it. Contributors
 * and the newsletter are evergreen and always shown.
 *
 * Cherokee Nana is a co-founder with her own profile, not a top-level
 * section — her hub is linked from the footer and her byline, not the
 * masthead.
 */
import {
  getArticles,
  getAuthorBySlug,
  getBooks,
  getCategories,
  getConversations,
  getLiveSubcategories,
  getSeries,
  getTags,
  getVideos,
} from "@/lib/content/api";
import { subcategoryHref } from "@/lib/content/subcategories";
import { siteConfig } from "@/lib/site-config";

export interface NavItem {
  label: string;
  href: string;
  /** Subcategories with something published in them. */
  children?: NavItem[];
}

async function activeCategories() {
  const [articles, categories] = await Promise.all([getArticles(), getCategories()]);
  const used = new Set(articles.map((a) => a.category));
  return categories.filter((c) => used.has(c.slug));
}

export async function buildNav(): Promise<NavItem[]> {
  // Every section that has something in it, in masthead order (see
  // lib/content/sections.ts). The footer's Sections column is the same list.
  const [categories, subcategories] = await Promise.all([
    activeCategories(),
    getLiveSubcategories(),
  ]);
  const items: NavItem[] = categories.map((c) => ({
    label: c.name,
    href: `/category/${c.slug}`,
    children: subcategories
      .filter((s) => s.category === c.slug)
      .map((s) => ({ label: s.name, href: subcategoryHref(c.slug, s.slug) })),
  }));

  items.push({ label: "Contributors", href: "/authors" });

  // Nothing published at all. Fall back to evergreen pages rather than
  // section links, which 404 while their sections are empty.
  return items.length > 1 ? items : siteConfig.nav;
}

export async function buildFooterColumns(): Promise<
  { title: string; links: NavItem[] }[]
> {
  const [categories, books, videos, conversations, cherokeeNana, tags, series] = await Promise.all([
    activeCategories(),
    getBooks(),
    getVideos(),
    getConversations(),
    getAuthorBySlug("cherokee-nana"),
    getTags(),
    getSeries(),
  ]);

  const columns: { title: string; links: NavItem[] }[] = [];

  // Sections only appear once they hold something — their pages 404 while
  // empty, and a footer full of dead links is worse than a shorter footer.
  if (categories.length > 0) {
    columns.push({
      title: "Sections",
      links: categories.map((c) => ({ label: c.name, href: `/category/${c.slug}` })),
    });
  }

  // Her hub 404s if the byline isn't in the database, so don't advertise it.
  columns.push(
    ...siteConfig.footerColumns.map((column) => ({
      ...column,
      links: column.links.filter(
        (link) => link.href !== "/cherokee-nana" || Boolean(cherokeeNana)
      ),
    }))
  );

  const collections: NavItem[] = [];
  if (series.length > 0) collections.push({ label: "Series", href: "/series" });
  if (conversations.length > 0) collections.push({ label: "Conversations", href: "/conversations" });
  if (books.length > 0) collections.push({ label: "Books", href: "/books" });
  if (videos.length > 0) collections.push({ label: "Videos", href: "/videos" });
  // The tag index is only meaningful once articles carry tags; the page says
  // so gracefully, but there's no reason to advertise an empty room.
  if (tags.length > 0) collections.push({ label: "Tags", href: "/tag" });
  if (collections.length > 0) columns.push({ title: "Collections", links: collections });

  return columns;
}
