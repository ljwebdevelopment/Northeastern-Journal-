import { notFound } from "next/navigation";
import { isContentType } from "@/lib/content/content-type";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireNewsroomUser, canPublish } from "@/lib/auth/roles";
import { ArticleEditor, type EditorArticle } from "@/components/admin/article-editor";
import { ReviewThread } from "@/components/admin/review-thread";
import { RevisionHistory } from "@/components/admin/revision-history";
import { loadArticleBylines, loadEditorContext, loadTwoAnswers } from "../editor-data";

export const metadata = { title: "Edit Article" };

export default async function EditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; saved?: string }>;
}) {
  const { id } = await params;
  const { notice, saved } = await searchParams;
  // A brand-new article redirects here after its first save, so the action's
  // own result message is gone by the time this renders.
  const banner = notice ?? (saved ? "Saved. This article now has its own URL." : null);

  const user = await requireNewsroomUser(`/admin/articles/${id}`);
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const { data: row } = await supabase
    .from("articles")
    .select(
      `*, category:categories(slug), author:authors!articles_author_id_fkey(slug), article_tags(tag:tags(slug, name))`
    )
    .eq("id", id)
    .maybeSingle();

  if (!row) notFound();

  const category = row.category as unknown as { slug: string } | null;
  const author = row.author as unknown as { slug: string } | null;
  const tagRows = (row.article_tags ?? []) as unknown as {
    tag: { slug: string; name: string } | null;
  }[];

  const bylines = await loadArticleBylines(row.id);

  const article: EditorArticle = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle ?? "",
    excerpt: row.excerpt ?? "",
    bodyHtml: row.body_html ?? "",
    bodyMarkdown: row.body_markdown ?? "",
    status: row.status,
    publishedAt: row.published_at,
    scheduledFor: row.scheduled_for,
    categorySlug: category?.slug ?? "",
    subcategoryId: row.subcategory_id ?? "",
    authorSlug: author?.slug ?? "",
    coAuthorSlugs: bylines.coAuthorSlugs,
    featuredSlugs: bylines.featuredSlugs,
    featuredImageUrl: row.featured_image_url ?? "",
    featuredImageAlt: row.featured_image_alt ?? "",
    featuredImageCaption: row.featured_image_caption ?? "",
    seoTitle: row.seo_title ?? "",
    metaDescription: row.meta_description ?? "",
    tags: tagRows.map((t) => t.tag?.name).filter((n): n is string => Boolean(n)),
    region: row.region ?? "",
    isTrending: row.is_trending,
    notifySubscribers: row.notify_subscribers,
    notifyAudience: row.notify_audience ?? "author",
    notifiedAt: row.notified_at,
    updatedAt: row.updated_at,
    displayUpdatedAt: row.display_updated_at ?? null,
    correctionNote: row.correction_note ?? "",
    correctionAt: row.correction_at ?? null,
    contentType: isContentType(row.content_type) ? row.content_type : null,
    contentSource: row.content_source ?? "",
    guestName: row.guest_name ?? "",
    guestUrl: row.guest_url ?? "",
    guestCredit: row.guest_credit ?? "",
    seriesId: row.series_id ?? "",
    seriesPart: row.series_part ?? null,
    twoAnswers: await loadTwoAnswers(row),
    previewToken: row.preview_token,
  };

  const context = await loadEditorContext(user.profile.role === "admin");

  return (
    <>
      {banner && (
        <p className="mx-auto mb-4 max-w-5xl rounded-lg bg-surface px-4 py-3 text-sm text-muted">
          {banner}
        </p>
      )}
      <ArticleEditor
        article={article}
        categories={context.categories}
        subcategories={context.subcategories}
        authors={context.authors}
        canPublish={canPublish(user.profile.role)}
        authorSubscriberCounts={context.authorSubscriberCounts}
        subscriberCount={context.subscriberCount}
        emailReady={context.emailReady}
        series={context.series}
        usedParts={context.usedParts}
      />

      {/*
        Both live outside the editor's form: their buttons are forms of their
        own, and nesting one form inside another is invalid HTML that browsers
        resolve by dropping the inner one — the Restore button would silently
        submit the article instead.
      */}
      <ReviewThread
        articleId={row.id}
        canDecide={canPublish(user.profile.role)}
        inReview={row.status === "in_review"}
        returnTo={`/admin/articles/${row.id}`}
      />
      <RevisionHistory articleId={row.id} />
    </>
  );
}
