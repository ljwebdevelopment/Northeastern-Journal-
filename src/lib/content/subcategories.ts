import type { Article, CategorySlug, Subcategory } from "./types";

/**
 * Which subcategories readers may see. Pure, so it can be tested.
 *
 * `articles` must be the published list: a subcategory appears with its first
 * published story and disappears with its last, everywhere at once.
 */
export function liveSubcategories(
  articles: readonly Pick<Article, "category" | "subcategory">[],
  subcategories: readonly Subcategory[]
): Subcategory[] {
  // Slugs are unique within a section, not across the site.
  const used = new Set(
    articles.flatMap((a) => (a.subcategory ? [`${a.category}/${a.subcategory.slug}`] : []))
  );
  return subcategories.filter((s) => used.has(`${s.category}/${s.slug}`));
}

export const subcategoryHref = (category: CategorySlug | string, slug: string) =>
  `/category/${category}/${slug}`;
