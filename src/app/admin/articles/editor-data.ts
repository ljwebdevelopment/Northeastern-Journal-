import "server-only";

import { createServerSupabase } from "@/lib/supabase/server";
import { isResendConfigured } from "@/lib/email/resend";
import type { EditorArticle, SeriesOption } from "@/components/admin/article-editor";
import type { UsedPart } from "@/lib/content/series";
import { parseTwoAnswers } from "@/lib/content/two-answers";
import type { ArticleRow } from "@/lib/supabase/types";

/** Everything the editor screen needs besides the article itself. */
export async function loadEditorContext(isAdmin: boolean) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      categories: [],
      subcategories: [],
      authors: [],
      authorSubscriberCounts: {} as Record<string, number>,
      subscriberCount: 0,
      emailReady: false,
      series: null as SeriesOption[] | null,
      usedParts: [] as UsedPart[],
    };
  }

  const [{ data: categories }, { data: subcategories }, { data: authors }, authorSubscriberCounts, subscriberCount, { data: series }, { data: parts }] =
    await Promise.all([
    supabase.from("categories").select("slug, name").order("sort_order"),
    // All of them, empty ones included, so an editor can file the first
    // story. Null before migration 0033, which hides the dropdown.
    supabase
      .from("subcategories")
      .select("id, name, category:categories(slug)")
      .order("sort_order"),
    supabase.from("authors").select("slug, name, role").eq("is_active", true).order("name"),
    // Announcements go only to an author's followers, so the editor shows
    // that number rather than the size of the whole list.
    isAdmin
      ? supabase
          .rpc("author_subscriber_counts")
          .then(({ data }) =>
            Object.fromEntries(
              ((data ?? []) as { author_slug: string; subscribers: number }[]).map((r) => [
                r.author_slug,
                r.subscribers,
              ])
            ) as Record<string, number>
          )
      : Promise.resolve({} as Record<string, number>),
    // For the "All subscribers" option.
    isAdmin
      ? supabase
          .from("subscribers")
          .select("id", { count: "exact", head: true })
          .eq("status", "confirmed")
          .then((r) => r.count ?? 0)
      : Promise.resolve(0),
    // Null before migration 0034, which hides the Series and Layout boxes.
    supabase
      .from("series")
      .select("id, title, planned_parts, archived_at")
      .order("created_at", { ascending: false }),
    // Every status: a draft's number is taken too.
    supabase
      .from("articles")
      .select("id, title, series_id, series_part")
      .not("series_id", "is", null)
      .limit(1000),
  ]);

  return {
    categories: categories ?? [],
    subcategories: (
      (subcategories ?? []) as unknown as {
        id: string;
        name: string;
        category: { slug: string } | null;
      }[]
    ).map((s) => ({ id: s.id, name: s.name, categorySlug: s.category?.slug ?? "" })),
    authors: authors ?? [],
    authorSubscriberCounts,
    subscriberCount,
    emailReady: isResendConfigured,
    series:
      series?.map((s) => ({
        id: s.id,
        title: s.title,
        plannedParts: s.planned_parts,
        archived: Boolean(s.archived_at),
      })) ?? null,
    usedParts: (parts ?? []).map((p) => ({
      seriesId: p.series_id!,
      part: p.series_part!,
      articleId: p.id,
      title: p.title,
    })),
  };
}

export const blankArticle = (authorSlug: string): EditorArticle => ({
  slug: "",
  title: "",
  subtitle: "",
  excerpt: "",
  bodyHtml: "",
  bodyMarkdown: "",
  status: "draft",
  publishedAt: null,
  scheduledFor: null,
  categorySlug: "",
  subcategoryId: "",
  authorSlug,
  coAuthorSlugs: [],
  featuredSlugs: [],
  featuredImageUrl: "",
  featuredImageAlt: "",
  featuredImageCaption: "",
  seoTitle: "",
  metaDescription: "",
  tags: [],
  region: "",
  isTrending: false,
  notifySubscribers: false,
  notifyAudience: "author",
  notifiedAt: null,
  displayUpdatedAt: null,
  correctionNote: "",
  correctionAt: null,
  contentType: null,
  contentSource: "",
  guestName: "",
  guestUrl: "",
  guestCredit: "",
  seriesId: "",
  seriesPart: null,
  twoAnswers: null,
});

/** A stored two-answer article as the editor holds it: authors by slug. */
export async function loadTwoAnswers(
  row: Pick<ArticleRow, "layout" | "two_answers">
): Promise<EditorArticle["twoAnswers"]> {
  const value = parseTwoAnswers(row.layout, row.two_answers);
  const supabase = value && (await createServerSupabase());
  if (!supabase) return null;
  const ids = value.answers.flatMap((a) => (a.authorId ? [a.authorId] : []));
  const { data } = ids.length
    ? await supabase.from("authors").select("id, slug").in("id", ids)
    : { data: [] };
  return {
    intro: value.intro,
    answers: value.answers.map((a) => ({
      authorSlug: data?.find((d) => d.id === a.authorId)?.slug ?? "",
      html: a.html,
    })),
  };
}

/**
 * An article's co-authors and tagged contributors, as slugs in byline order.
 * Empty when migration 0018 hasn't run, so the editor still opens.
 */
export async function loadArticleBylines(articleId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return { coAuthorSlugs: [], featuredSlugs: [] };

  type Row = { author: { slug: string } | null };
  const slugsFrom = (data: unknown) =>
    ((data ?? []) as Row[]).map((r) => r.author?.slug).filter((s): s is string => Boolean(s));

  const [co, featured] = await Promise.all([
    supabase
      .from("article_coauthors")
      .select("position, author:authors(slug)")
      .eq("article_id", articleId)
      .order("position"),
    supabase
      .from("article_mentions")
      .select("position, author:authors(slug)")
      .eq("article_id", articleId)
      .order("position"),
  ]);

  return { coAuthorSlugs: slugsFrom(co.data), featuredSlugs: slugsFrom(featured.data) };
}
