import type {
  Article,
  Author,
  Book,
  Category,
  Conversation,
  NewsletterIssue,
  Video,
} from "./types";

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

/**
 * Editorial content is empty by design.
 *
 * The site previously shipped with a placeholder archive so it never looked
 * bare before the CMS was populated. It is now retired: everything readers
 * see — articles, bylines, books, videos, conversations, newsletter issues —
 * comes from Supabase, written by the newsroom. Sections with nothing in
 * them hide rather than showing filler.
 *
 * `categories` above stays. It is reference data, not content: it defines the
 * sections available to write into and is what `supabase-source.ts` validates
 * every article's category slug against.
 */
export const authors: Author[] = [];

export const articles: Article[] = [];

export const books: Book[] = [];

export const videos: Video[] = [];

export const conversations: Conversation[] = [];

export const newsletterIssues: NewsletterIssue[] = [];
