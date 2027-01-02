import "server-only";

import { normalizeTime, type WeekItem } from "./week-items";
import { COMMENTS_CACHE_TAG, createPublicSupabase } from "@/lib/supabase/server";
import type {
  ArticleWithRelations,
  AuthorRow,
  BookRow,
  CategoryRow,
  ConversationRow,
  ConversationTurn,
  NewsletterIssueRow,
  NewsletterItem,
  PublicCommentRow,
  VideoRow,
} from "@/lib/supabase/types";
import { htmlToParagraphs } from "@/lib/richtext";
import { sectionSponsor } from "./section-sponsor";
import type {
  Article,
  Author,
  Book,
  Category,
  CategorySlug,
  Conversation,
  NewsletterIssue,
  NewsletterIssueItem,
  Series,
  Subcategory,
  Video,
} from "./types";
import { categories as fallbackCategories } from "./data";
import { markContentDegraded } from "./outage";
import { resolveContentType } from "./content-type";
import { guestFromRow } from "./guest";
import { parseTwoAnswers } from "./two-answers";
import { RETIRED_SECTIONS } from "./sections";

/**
 * Reads published content out of Supabase and maps it onto the app's domain
 * types — articles, bylines, sections, and the collections (books, videos,
 * conversations). Newsletter issues have their own reader above.
 *
 * Every function is failure-tolerant: if Supabase is unreachable, unconfigured,
 * or missing a migration, it returns an empty array. `api.ts` then serves the
 * (now empty) fallback arrays from `data.ts`, and the affected section hides
 * itself rather than showing an error page.
 *
 * Never put the current time in a query here. The request URL is the cache
 * key, so a timestamp makes every request unique and sends every page render
 * to the database. RLS already hides rows whose `published_at` is in the
 * future (migrations 0001 and 0014).
 */

/**
 * Columns added by later migrations. Requesting a column that doesn't exist
 * fails the whole query, which would empty the site of every real article, so
 * each is requested separately from the base list and dropped on retry when
 * the database says it is missing. Once a migration has run everywhere, its
 * column can be folded into the base list.
 */
const OPTIONAL_ARTICLE_COLUMNS = [
  { column: "like_count", migration: "0009", without: "likes" },
  { column: "display_updated_at", migration: "0021", without: "Updated times" },
  // Without these, labels fall back to the section-and-byline default.
  { column: "content_type", migration: "0022", without: "stored content types" },
  { column: "content_source", migration: "0022", without: "stored press sources" },
  { column: "correction_note", migration: "0027", without: "correction notes" },
  { column: "correction_at", migration: "0027", without: "correction dates" },
  { column: "guest_name", migration: "0032", without: "guest writers" },
  { column: "guest_url", migration: "0032", without: "guest links" },
  { column: "guest_credit", migration: "0032", without: "guest credit lines" },
  // A join, not a column: the error names the missing table.
  {
    column: "subcategory:subcategories(slug, name)",
    errorName: "subcategories",
    migration: "0033",
    without: "subcategories",
  },
  // Added together, so asked for together: the error names the first.
  {
    column: "series_id, series_part, layout, two_answers",
    errorName: "series_id",
    migration: "0034",
    without: "series and two-answer layouts",
  },
] as const;

type OptionalArticleColumn = (typeof OPTIONAL_ARTICLE_COLUMNS)[number]["column"];

const articleSelect = (optional: readonly OptionalArticleColumn[]) =>
  [ARTICLE_SELECT_BASE.trim(), ...optional].join(", ");

/**
 * The optional column an error complains about, if any, and the list without
 * it. Logs which migration to run.
 */
function dropMissingColumn(
  message: string,
  optional: readonly OptionalArticleColumn[]
): OptionalArticleColumn[] | null {
  const missing = OPTIONAL_ARTICLE_COLUMNS.find(
    (c) =>
      optional.includes(c.column) &&
      message.includes("errorName" in c ? c.errorName : c.column)
  );
  if (!missing) return null;
  console.warn(
    `[content] ${missing.column} missing — run migration ${missing.migration}. Serving without ${missing.without}.`
  );
  return optional.filter((c) => c !== missing.column);
}

const ALL_OPTIONAL_COLUMNS = OPTIONAL_ARTICLE_COLUMNS.map((c) => c.column);

const ARTICLE_SELECT_BASE = `
  id, slug, title, subtitle, excerpt, body_html, status, published_at, updated_at,
  featured_image_url, featured_image_alt, featured_image_caption,
  seo_title, meta_description, canonical_url,
  reading_minutes, word_count, region, view_count,
  is_trending,
  category:categories(slug, name),
  author:authors!articles_author_id_fkey(slug, name, role, photo_url, bio),
  article_tags(tag:tags(slug, name))
`;


const knownCategorySlugs = new Set(fallbackCategories.map((c) => c.slug));

function asCategorySlug(slug: string | undefined | null): CategorySlug {
  if (slug && knownCategorySlugs.has(slug as CategorySlug)) return slug as CategorySlug;
  // A retired section (migration 0023) reads as the section that replaced
  // it, so stories land in the right place even before the migration runs.
  if (slug && RETIRED_SECTIONS[slug]) return RETIRED_SECTIONS[slug];
  // A category added in the CMS that predates the union type still renders;
  // it just doesn't get compile-time narrowing.
  return (slug ?? "local-news") as CategorySlug;
}

const PLACEHOLDER_IMAGE = "/logo-mark.svg";

export function mapArticle(row: ArticleWithRelations): Article {
  const twoAnswers = parseTwoAnswers(row.layout, row.two_answers);
  const bodyHtml = row.body_html ?? "";
  const guest = guestFromRow(row);
  const contentType = resolveContentType(
    { type: row.content_type, source: row.content_source },
    {
      categorySlug: row.category?.slug,
      authorRole: guest ? null : row.author?.role,
      authorName: guest?.name ?? row.author?.name,
    }
  );
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    excerpt: row.excerpt ?? "",
    bodyHtml,
    body: htmlToParagraphs(bodyHtml),
    category: asCategorySlug(row.category?.slug),
    subcategory: row.subcategory
      ? { slug: row.subcategory.slug, name: row.subcategory.name }
      : undefined,
    authorSlug: guest ? "" : (row.author?.slug ?? ""),
    guest,
    series:
      row.series_id && row.series_part
        ? { id: row.series_id, part: row.series_part }
        : undefined,
    layout: twoAnswers ? "two_answers" : "standard",
    twoAnswers,
    publishedAt: row.published_at ?? row.created_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? undefined,
    displayUpdatedAt: row.display_updated_at ?? undefined,
    correctionNote: row.correction_note?.trim() || undefined,
    correctionAt: row.correction_note?.trim() ? (row.correction_at ?? undefined) : undefined,
    contentType: contentType.type,
    contentSource: contentType.source,
    image: row.featured_image_url ?? PLACEHOLDER_IMAGE,
    imageAlt: row.featured_image_alt || row.title,
    imageCaption: row.featured_image_caption ?? undefined,
    tags: (row.article_tags ?? [])
      .map((t) => t.tag?.slug)
      .filter((s): s is string => Boolean(s)),
    seoTitle: row.seo_title ?? undefined,
    metaDescription: row.meta_description ?? undefined,
    canonicalUrl: row.canonical_url ?? undefined,
    readingMinutes: row.reading_minutes ?? undefined,
    wordCount: row.word_count ?? undefined,
    viewCount: row.view_count ?? 0,
    likeCount: row.like_count ?? 0,
    trending: row.is_trending,
    mostRead: false,
    region: row.region ?? undefined,
  };
}

export function mapAuthor(row: AuthorRow): Author {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    role: row.role,
    photo: row.photo_url ?? PLACEHOLDER_IMAGE,
    bio: row.bio,
    longBio: row.long_bio || row.bio,
    social: (row.social ?? {}) as Author["social"],
    // Retired sections map onto their replacements, which can repeat.
    relatedTopics: [...new Set((row.related_topics ?? []).map(asCategorySlug))],
    username: row.username ?? undefined,
    location: row.location ?? undefined,
    email: row.email ?? undefined,
    website: row.website ?? undefined,
    featuredQuote: row.featured_quote ?? undefined,
    foundingRole: row.founding_role ?? undefined,
    quotes: row.quotes ?? [],
    readingList: row.reading_list ?? [],
    timeline: row.timeline ?? [],
    professionalLinks: row.professional_links ?? [],
    videoPlaylist: row.video_playlist ?? undefined,
    speaking: row.speaking ?? undefined,
    podcastUrl: row.podcast_url ?? undefined,
    showSubscriberCount: row.show_subscriber_count ?? true,
  };
}

export function mapCategory(row: CategoryRow): Category {
  return {
    // The row's own slug, not remapped: a retired section's row must not
    // stand in for the section that replaced it (api.ts drops such rows).
    slug: row.slug as CategorySlug,
    name: row.name,
    description: row.description,
    sponsor: sectionSponsor(row),
  };
}

/**
 * Co-authors and tagged ("featuring") contributors, keyed by article id.
 *
 * Read in their own queries rather than joined into ARTICLE_SELECT: these
 * tables arrive with migration 0018, and requesting a missing relation fails
 * the whole article query — which would empty the site. Here a missing table
 * just means single bylines and no tags. RLS limits the public to rows on
 * published articles, and both tables are small, so they are read whole.
 */
async function fetchBylineExtras(): Promise<{
  coAuthors: Map<string, string[]>;
  featured: Map<string, string[]>;
}> {
  const coAuthors = new Map<string, string[]>();
  const featured = new Map<string, string[]>();
  const supabase = createPublicSupabase();
  if (!supabase) return { coAuthors, featured };

  type Row = { article_id: string; position: number; author: { slug: string } | null };
  const load = async (table: "article_coauthors" | "article_mentions", into: Map<string, string[]>) => {
    const { data, error } = await supabase
      .from(table)
      .select("article_id, position, author:authors(slug)")
      .order("position");
    if (error || !data) {
      if (error) console.warn(`[content] ${table} unavailable — run migration 0018.`, error.message);
      return;
    }
    for (const row of data as unknown as Row[]) {
      if (!row.author?.slug) continue;
      const list = into.get(row.article_id) ?? [];
      list.push(row.author.slug);
      into.set(row.article_id, list);
    }
  };

  await Promise.all([load("article_coauthors", coAuthors), load("article_mentions", featured)]);
  return { coAuthors, featured };
}

/** Attaches co-authors and tagged contributors to mapped articles. */
async function withBylineExtras(articles: Article[]): Promise<Article[]> {
  if (articles.length === 0) return articles;
  const { coAuthors, featured } = await fetchBylineExtras();
  return articles.map((a) => {
    if (!a.id) return a;
    const co = (a.guest ? [] : coAuthors.get(a.id) ?? []).filter((slug) => slug !== a.authorSlug);
    const byline = new Set([a.authorSlug, ...co]);
    const tagged = (featured.get(a.id) ?? []).filter((slug) => !byline.has(slug));
    return { ...a, coAuthorSlugs: co, featuredAuthorSlugs: tagged };
  });
}

/** Every live article, newest first. Empty array if Supabase is unavailable. */
export async function fetchPublishedArticles(): Promise<Article[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const run = (select: string) =>
    supabase
      .from("articles")
      .select(select)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(500);

  // A database behind on migrations: retry without each missing column
  // rather than returning nothing. A missing like count or Updated time is a
  // cosmetic gap; an empty article list takes down the whole site.
  let optional: OptionalArticleColumn[] = [...ALL_OPTIONAL_COLUMNS];
  let { data, error } = await run(articleSelect(optional));
  for (let retries = 0; error && retries < OPTIONAL_ARTICLE_COLUMNS.length; retries++) {
    const fewer = dropMissingColumn(error.message, optional);
    if (!fewer) break;
    optional = fewer;
    ({ data, error } = await run(articleSelect(optional)));
  }

  if (error || !data) {
    if (error) console.error("[content] failed to load articles:", error.message);
    markContentDegraded();
    return [];
  }
  return withBylineExtras((data as unknown as ArticleWithRelations[]).map(mapArticle));
}

/**
 * Articles matching a search, found by Postgres.
 *
 * `websearch` is the parser that behaves the way people already expect from a
 * search box: bare words are ANDed, "a phrase" in quotes stays together, and a
 * leading `-` excludes. It also can't throw on malformed input, unlike the
 * `plainto`/`to_tsquery` family — a stray parenthesis from a reader is a
 * no-match, not a 500.
 *
 * Matching happens in Postgres against the GIN index; ranking happens in
 * `api.ts`, because results from the live archive and the placeholder archive
 * have to be ordered against each other by the same rule.
 */
export async function fetchArticleSearch(query: string, limit = 200): Promise<Article[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  /*
   * Several columns here can be absent on a database behind on migrations,
   * and each fails the whole query if requested: the optional columns above
   * and `search_vector` (0013). They are independent, so this degrades in two
   * steps rather than giving up at the first error — a site missing a like
   * count should still have a working search box, and vice versa.
   */
  const run = (select: string, ranked: boolean) => {
    const base = supabase
      .from("articles")
      .select(select)
      .eq("status", "published");

    const filtered = ranked
      ? base.textSearch("search_vector", query, { type: "websearch", config: "english" })
      : base.or(
          // The old behaviour: headline and summary only, no full-body scan.
          `title.ilike.%${likeTerm}%,excerpt.ilike.%${likeTerm}%,subtitle.ilike.%${likeTerm}%`
        );

    return filtered.order("published_at", { ascending: false }).limit(limit);
  };

  const likeTerm = query.replace(/[%_,]/g, " ").trim();
  if (!likeTerm) return [];

  let optional: OptionalArticleColumn[] = [...ALL_OPTIONAL_COLUMNS];
  let ranked = true;

  for (let attempt = 0; attempt < OPTIONAL_ARTICLE_COLUMNS.length + 2; attempt++) {
    const { data, error } = await run(articleSelect(optional), ranked);

    if (!error && data) {
      return withBylineExtras((data as unknown as ArticleWithRelations[]).map(mapArticle));
    }
    if (!error) return [];

    const fewer = dropMissingColumn(error.message, optional);
    if (fewer) {
      optional = fewer;
      continue;
    }
    if (/search_vector/.test(error.message) && ranked) {
      console.warn(
        "[content] falling back to basic search — run migration 0013 to enable full-text search."
      );
      ranked = false;
      continue;
    }

    console.error("[content] search failed:", error.message);
    return [];
  }

  return [];
}

export async function fetchAuthors(): Promise<Author[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("authors")
    .select("*")
    .eq("is_active", true)
    .order("name");

  if (error || !data) {
    markContentDegraded();
    return [];
  }
  return data.map(mapAuthor);
}

/**
 * Published article slugs ranked by reads over the last `days` days
 * (migration 0024). Null when the function isn't there yet, so the caller
 * can fall back to lifetime counts instead of showing nothing.
 */
export async function fetchMostReadSlugs(days: number, maxItems = 20): Promise<string[] | null> {
  const supabase = createPublicSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("most_read_recent", {
    days,
    max_items: maxItems,
  });
  if (error || !data) {
    if (error) console.warn("[content] most_read_recent unavailable — run migration 0024.", error.message);
    return null;
  }
  return data.map((r) => r.slug);
}

/**
 * "This Week" items dated from `from` to `to` ("2026-12-15"), soonest first.
 * RLS already hides past items from the public; the date range keeps the
 * cached request keyed by day, so yesterday's answer isn't served today.
 * An empty list on any error: the strip simply doesn't show.
 */
export async function fetchWeekItems(from: string, to: string): Promise<WeekItem[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("week_items")
    .select("id, item_date, item_time, text, location, url")
    .eq("is_hidden", false)
    .gte("item_date", from)
    .lte("item_date", to)
    .order("item_date")
    .order("item_time", { nullsFirst: true })
    .limit(20);
  if (error || !data) {
    if (error) console.warn("[content] week_items unavailable — run migration 0025.", error.message);
    return [];
  }
  return data.map((r) => ({
    id: r.id,
    date: r.item_date,
    time: normalizeTime(r.item_time),
    text: r.text,
    location: r.location,
    url: r.url,
    hidden: false,
  }));
}

export async function fetchCategories(): Promise<Category[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order");

  if (error || !data) {
    markContentDegraded();
    return [];
  }
  return data.map(mapCategory);
}

/** Every subcategory, used or not, in display order within its section. */
export async function fetchSubcategories(): Promise<Subcategory[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("subcategories")
    .select("slug, name, category:categories(slug)")
    .order("sort_order");

  if (error || !data) {
    if (error) console.warn("[content] subcategories unavailable — run migration 0033.", error.message);
    return [];
  }
  return (data as unknown as { slug: string; name: string; category: { slug: string } | null }[])
    .filter((r) => r.category)
    .map((r) => ({ slug: r.slug, name: r.name, category: r.category!.slug as CategorySlug }));
}

/**
 * Series that have a published part; RLS hides the rest. Archived ones are
 * included, because their articles still link to them.
 */
export async function fetchSeries(): Promise<Series[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("series")
    .select(
      "id, slug, title, description, cover_image_url, cover_image_alt, planned_parts, status, archived_at"
    )
    .order("created_at");

  if (error || !data) {
    if (error) console.warn("[content] series unavailable — run migration 0034.", error.message);
    return [];
  }
  return data.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    cover: r.cover_image_url ?? undefined,
    coverAlt: r.cover_image_alt,
    plannedParts: r.planned_parts ?? undefined,
    status: r.status,
    archived: Boolean(r.archived_at),
  }));
}

/**
 * Sent newsletter issues, newest first, for the public archive.
 *
 * Renders from each issue's `snapshot` — the copy written at send time — not
 * from the article ids it was assembled from. An archived issue is a record of
 * what subscribers received, so it must not drift when an article is later
 * edited or unpublished. Drafts are invisible here: the anon policy on
 * `newsletter_issues` only exposes rows with status 'sent'.
 */
export async function fetchNewsletterIssues(): Promise<NewsletterIssue[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("newsletter_issues")
    .select("slug, title, summary, intro, issue_number, sent_at, snapshot")
    .eq("status", "sent")
    .order("sent_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    markContentDegraded();
    return [];
  }
  return data.map(mapNewsletterIssue);
}

const mapNewsletterItem = (item: NewsletterItem): NewsletterIssueItem => ({
  slug: item.slug,
  title: item.title,
  excerpt: item.excerpt,
  url: item.url,
  imageUrl: item.imageUrl ?? undefined,
  imageAlt: item.imageAlt || item.title,
  categoryName: item.categoryName ?? undefined,
  authorName: item.authorName ?? undefined,
  publishedAt: item.publishedAt,
  readingMinutes: item.readingMinutes ?? undefined,
  viewCount: item.viewCount ?? undefined,
});

function mapNewsletterIssue(
  row: Pick<
    NewsletterIssueRow,
    "slug" | "title" | "summary" | "intro" | "issue_number" | "sent_at" | "snapshot"
  >
): NewsletterIssue {
  const snapshot = row.snapshot;
  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    intro: row.intro,
    issueNumber: row.issue_number ?? 0, // always set once sent
    publishedAt: row.sent_at ?? new Date().toISOString(),
    lead: snapshot?.lead ? mapNewsletterItem(snapshot.lead) : null,
    latest: (snapshot?.latest ?? []).map(mapNewsletterItem),
    trending: (snapshot?.trending ?? []).map(mapNewsletterItem),
  };
}

/**
 * How many confirmed subscribers follow this author.
 *
 * Reads through `author_subscriber_count`, a security-definer function that
 * returns a number and never a row — the subscriber list itself stays
 * unreadable to `anon`.
 */
export async function fetchAuthorSubscriberCount(slug: string): Promise<number> {
  const supabase = createPublicSupabase();
  if (!supabase) return 0;

  const { data, error } = await supabase.rpc("author_subscriber_count", {
    author_slug: slug,
  });
  if (error) return 0;
  return typeof data === "number" ? data : 0;
}

// ---------------------------------------------------------------------------
// Collections: books, videos, conversations, newsletter issues
// ---------------------------------------------------------------------------
// Each is one query with no joins beyond a slug lookup, and each returns an
// empty array on failure so a missing table (migration 0014 not yet run) hides
// the section rather than breaking the page that lists it.

const PUBLISHED = <T>(rows: T[] | null) => rows ?? [];

/**
 * Reports a collection query that failed, without shouting about a migration
 * that simply hasn't been run yet.
 *
 * A missing table or column is a setup step, not a fault, and logging it as an
 * error once per collection per page render buries the failures that do need
 * attention. Anything else is a real error and is logged as one.
 */
function reportCollectionError(what: string, message: string) {
  const notMigrated =
    message.includes("does not exist") || message.includes("schema cache");

  if (notMigrated) {
    console.warn(`[content] ${what} unavailable — run migration 0014_collections.sql.`);
  } else {
    console.error(`[content] failed to load ${what}:`, message);
  }
}

export async function fetchBooks(): Promise<Book[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("books")
    .select("*, author:authors(slug)")
    .eq("is_published", true)
    .order("sort_order")
    .order("published_at", { ascending: false });

  if (error) {
    markContentDegraded();
    reportCollectionError("books", error.message);
    return [];
  }

  return PUBLISHED(data as unknown as (BookRow & { author: { slug: string } | null })[]).map(
    (row) => ({
      slug: row.slug,
      title: row.title,
      authorSlug: row.author?.slug ?? "",
      cover: row.cover_url ?? PLACEHOLDER_IMAGE,
      synopsis: row.synopsis,
      reviewExcerpt: row.review_excerpt,
      buyUrl: row.buy_url ?? "",
      publishedAt: row.published_at,
      readingGuideUrl: row.reading_guide_url ?? undefined,
    })
  );
}

export async function fetchVideos(): Promise<Video[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("videos")
    .select("*, category:categories(slug)")
    .eq("is_published", true)
    .order("sort_order")
    .order("published_at", { ascending: false });

  if (error) {
    markContentDegraded();
    reportCollectionError("videos", error.message);
    return [];
  }

  return PUBLISHED(
    data as unknown as (VideoRow & { category: { slug: string } | null })[]
  ).map((row) => ({
    slug: row.slug,
    title: row.title,
    description: row.description,
    youtubeId: row.youtube_id,
    // YouTube serves a thumbnail for every video, so an editor who didn't
    // upload one still gets a picture rather than a grey box.
    thumbnail: row.thumbnail_url || `https://i.ytimg.com/vi/${row.youtube_id}/hqdefault.jpg`,
    category: asCategorySlug(row.category?.slug),
    publishedAt: row.published_at,
    playlist: row.playlist ?? undefined,
  }));
}

export async function fetchConversations(): Promise<Conversation[]> {
  const supabase = createPublicSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("conversations")
    .select("*")
    .eq("is_published", true)
    .order("sort_order")
    .order("published_at", { ascending: false });

  if (error) {
    markContentDegraded();
    reportCollectionError("conversations", error.message);
    return [];
  }

  return PUBLISHED(data as unknown as ConversationRow[]).map((row) => ({
    slug: row.slug,
    title: row.title,
    format: row.format,
    participants: row.participants ?? [],
    excerpt: row.excerpt,
    // JSONB is `unknown` as far as the type system is concerned, and this is
    // rendered as text, so drop anything that isn't a well-formed turn rather
    // than trusting the column's shape.
    body: Array.isArray(row.body)
      ? (row.body as ConversationTurn[]).filter(
          (turn) => turn && typeof turn.speaker === "string" && typeof turn.text === "string"
        )
      : [],
    publishedAt: row.published_at,
    image: row.image_url ?? PLACEHOLDER_IMAGE,
  }));
}

/** Follower counts for the whole roster, keyed by author slug. */
export async function fetchAuthorSubscriberCounts(): Promise<Record<string, number>> {
  const supabase = createPublicSupabase();
  if (!supabase) return {};

  const { data, error } = await supabase.rpc("author_subscriber_counts");
  if (error || !data) return {};

  return Object.fromEntries(
    (data as { author_slug: string; subscribers: number }[]).map((row) => [
      row.author_slug,
      row.subscribers,
    ])
  );
}

/**
 * The public comment thread for an article, oldest first.
 *
 * Reads through `get_article_comments`, which omits `delete_token` and the
 * stored IP/user-agent — so nothing this returns is unsafe to render.
 *
 * Cached for a minute under COMMENTS_CACHE_TAG, which the comment routes clear
 * on every post and delete. It used to be read uncached, and that made every
 * article page render on each request: Next treats a page that reads
 * uncached data as fully dynamic. A reader who posts still sees their comment
 * at once; the comment section adds it in the browser.
 */
export async function fetchArticleComments(slug: string): Promise<PublicCommentRow[]> {
  const supabase = createPublicSupabase(60, [COMMENTS_CACHE_TAG]);
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_article_comments", {
    article_slug: slug,
  });
  if (error || !data) {
    markContentDegraded();
    return [];
  }
  return data;
}
