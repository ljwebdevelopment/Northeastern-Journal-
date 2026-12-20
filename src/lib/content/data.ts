/**
 * The site's sections: reference data, not content. Defines the sections
 * available to write into and is what `supabase-source.ts` validates every
 * article's category slug against. Everything readers see comes from
 * Supabase. (The launch-time placeholder archive that used to live here has
 * been removed.)
 */
import type { Category } from "./types";

export const categories: Category[] = [
  // Same order as SECTION_SLUGS in ./sections.ts: the masthead order.
  { slug: "local-news", name: "Local News", description: "Reporting from our home communities." },
  { slug: "politics", name: "Politics", description: "Civic power, policy, and the people it affects." },
  { slug: "education", name: "Education", description: "Schools, learning, and the future of our classrooms." },
  { slug: "culture", name: "Culture", description: "Art, tradition, and the stories we tell each other." },
  { slug: "faith", name: "Faith", description: "Belief, congregation, and moral life in the region." },
  { slug: "opinion", name: "Opinion", description: "Argued perspectives from our contributors." },
  { slug: "essays", name: "Essays", description: "Personal essays, reflections and memoir: first-person writing on a life as it is lived." },
];
