/**
 * The site's seven sections and the retired ones they replaced (migration
 * 0023). One list for the masthead, mobile menu, footer, homepage and section
 * pages, so they can't drift apart again.
 *
 * No imports: next.config.ts reads RETIRED_SECTIONS to build its redirects.
 */

/** In masthead order. */
export const SECTION_SLUGS = [
  "local-news",
  "politics",
  "education",
  "culture",
  "faith",
  "opinion",
  "essays",
] as const;

export type SectionSlug = (typeof SECTION_SLUGS)[number];

/** Retired section → the section that took in its stories. */
export const RETIRED_SECTIONS: Readonly<Record<string, SectionSlug>> = {
  "personal-essay": "essays",
  reflections: "essays",
  memoir: "essays",
  generations: "essays",
  editorial: "essays",
  // Renamed to Generations long ago; point straight at the final home.
  "family-perspectives": "essays",
  "community-voices": "opinion",
  community: "local-news",
  events: "local-news",
  "national-news": "politics",
  "world-news": "politics",
  history: "culture",
  books: "culture",
  criticism: "culture",
  poetry: "culture",
  interviews: "culture",
};

export const isSectionSlug = (slug: string | null | undefined): slug is SectionSlug =>
  Boolean(slug) && (SECTION_SLUGS as readonly string[]).includes(slug as string);
