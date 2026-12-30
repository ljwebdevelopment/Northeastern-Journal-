import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { createAdminSupabase, CONTENT_CACHE_TAG } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";
import { sendArticleAnnouncement } from "@/lib/email/send";
import { emailConfig } from "@/lib/email/resend";
import { joinNames } from "@/lib/content/byline-names";

/**
 * Publishes any article whose scheduled time has passed, then emails the ones
 * that asked for an announcement.
 *
 * Wired to Vercel Cron in `vercel.json`. Vercel sends CRON_SECRET as a bearer
 * token; requests without it are rejected so the endpoint can't be triggered
 * by anyone who finds the URL.
 *
 * The schedule is once daily (`0 11 * * *`) because the Vercel Hobby plan
 * rejects any deployment whose cron runs more often than that. On Pro, change
 * it in vercel.json to a five-minute interval. This endpoint is also safe to
 * call by hand at any time.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");

  if (!secret) {
    return NextResponse.json(
      { ok: false, message: "CRON_SECRET is not configured." },
      { status: 503 }
    );
  }
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, message: "Unauthorized." }, { status: 401 });
  }
  if (!hasServiceRole) {
    return NextResponse.json(
      { ok: false, message: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
      { status: 503 }
    );
  }

  const supabase = createAdminSupabase();

  // Flips due articles to published and hands back the rows it changed.
  const { data: published, error } = await supabase.rpc("publish_due_articles");

  if (error) {
    console.error("[cron] publish_due_articles failed:", error.message);
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }

  const rows = published ?? [];
  if (rows.length === 0) {
    return NextResponse.json({ ok: true, published: 0, notified: 0 });
  }

  // Route handlers can't use `updateTag`; expire the tag outright instead.
  revalidateTag(CONTENT_CACHE_TAG, { expire: 0 });
  revalidatePath("/", "layout");

  // Announce the ones that opted in and haven't been announced already.
  let notified = 0;
  for (const article of rows) {
    if (!article.notify_subscribers || article.notified_at) continue;
    // A guest writer has no followers, so only "all" has anyone to email.
    if (article.guest_name && article.notify_audience !== "all") continue;

    const { data: joined } = await supabase
      .from("articles")
      .select("category:categories(slug, name), author:authors!articles_author_id_fkey(name)")
      .eq("id", article.id)
      .maybeSingle();

    const category = joined?.category as unknown as { slug: string; name: string } | null;
    const author = joined?.author as unknown as { name: string } | null;

    // Only followers of the lead author or a co-author are emailed. A
    // database without migration 0018 errors here and keeps the lead alone.
    const { data: coRows } = await supabase
      .from("article_coauthors")
      .select("author_id, author:authors(name)")
      .eq("article_id", article.id)
      .order("position");
    const coAuthors = (coRows ?? []) as unknown as {
      author_id: string;
      author: { name: string } | null;
    }[];
    const authorIds = [
      article.author_id,
      ...coAuthors.map((r) => r.author_id),
    ].filter((id): id is string => Boolean(id));

    // Stamp first so a retried cron run can't double-send.
    await supabase
      .from("articles")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", article.id);

    const result = await sendArticleAnnouncement({
      articleId: article.id,
      // "all" sends to everyone; anything else (including a database without
      // migration 0020) keeps it to the byline's followers.
      authorIds: (article as { notify_audience?: string }).notify_audience === "all" ? null : authorIds,
      title: article.title,
      excerpt: article.excerpt,
      url: `${emailConfig.siteUrl}/article/${category?.slug ?? "local-news"}/${article.slug}`,
      imageUrl: article.featured_image_url,
      imageAlt: article.featured_image_alt ?? article.title,
      authorName:
        article.guest_name ?? joinNames([author?.name, ...coAuthors.map((r) => r.author?.name)]),
      publishedAt: article.published_at ?? new Date().toISOString(),
      categoryName: category?.name ?? null,
      categorySlug: category?.slug ?? null,
      readingMinutes: article.reading_minutes,
    });

    if (result.sent > 0) {
      notified += 1;
    } else {
      // Nothing went out — clear the stamp so it can be retried next run.
      await supabase.from("articles").update({ notified_at: null }).eq("id", article.id);
      console.error("[cron] announcement failed:", result.message);
    }
  }

  return NextResponse.json({
    ok: true,
    published: rows.length,
    notified,
    slugs: rows.map((r) => r.slug),
  });
}
