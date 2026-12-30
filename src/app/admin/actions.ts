"use server";

import { isContentType } from "@/lib/content/content-type";
import { parseGuestUrl } from "@/lib/content/guest";
import { joinNames } from "@/lib/content/byline-names";
import { parsePart } from "@/lib/content/series";
import {
  joinTwoAnswers,
  parseTwoAnswers,
  twoAnswersProblem,
  type ArticleLayout,
  type TwoAnswersRow,
} from "@/lib/content/two-answers";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { marked } from "marked";
import { createServerSupabase, CONTENT_CACHE_TAG } from "@/lib/supabase/server";
import { getSessionUser, canPublish, canWrite } from "@/lib/auth/roles";
import {
  autoExcerpt,
  countWords,
  htmlToText,
  readingMinutesFor,
  slugify,
} from "@/lib/richtext";
import { sanitizeArticleHtml } from "@/lib/article-html";
import { sendArticleAnnouncement } from "@/lib/email/send";
import { emailConfig } from "@/lib/email/resend";
import type { ArticleRow, ArticleStatus, NotifyAudience, UserRole } from "@/lib/supabase/types";
import { formatDateTime, fromSiteInputValue } from "@/lib/dates";

export interface ActionState {
  ok: boolean;
  message: string;
  /** Field-level validation errors, keyed by input name. */
  errors?: Record<string, string>;
  articleId?: string;
}

const ok = (message: string, extra: Partial<ActionState> = {}): ActionState => ({
  ok: true,
  message,
  ...extra,
});
const fail = (message: string, errors?: Record<string, string>): ActionState => ({
  ok: false,
  message,
  errors,
});

/**
 * Clears the public site's data cache so a publish appears immediately.
 *
 * `updateTag` rather than `revalidateTag`: it gives read-your-own-writes
 * inside a Server Action, so the editor sees the new state on the very next
 * render instead of a stale one.
 */
function refreshPublicSite() {
  updateTag(CONTENT_CACHE_TAG);
  revalidatePath("/", "layout");
}

const str = (form: FormData, key: string) => (form.get(key) as string | null)?.trim() ?? "";
const bool = (form: FormData, key: string) => form.get(key) === "on" || form.get(key) === "true";

// ---------------------------------------------------------------------------
// Save (create or update) an article
// ---------------------------------------------------------------------------

/**
 * One action handles the whole editor. Which button was pressed arrives as
 * `intent`, and that alone decides the resulting status:
 *
 *   save      → keep the current status (draft stays draft, live stays live)
 *   draft     → move back to draft (this is "unpublish", and "withdraw")
 *   submit    → hand it to the desk for review
 *   publish   → live now
 *   schedule  → live at `scheduled_for`
 *   archive   → hidden from the public, kept in the archive
 */
export async function saveArticle(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user || !canWrite(user.profile.role)) {
    return fail("You don't have permission to write articles.");
  }

  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase is not configured.");

  const id = str(formData, "id");
  const intent = str(formData, "intent") || "save";
  const title = str(formData, "title");

  if (!title) return fail("A title is required.", { title: "Give the article a title." });

  // Absent on a database without migration 0034: the form doesn't send it.
  const hasLayout = formData.has("layout");
  const isTwoAnswers = str(formData, "layout") === "two_answers";

  // --- Guest writer: credited instead of an author, with no profile ---------
  const isGuest = !isTwoAnswers && str(formData, "guest_mode") === "on";
  const guestName = str(formData, "guest_name");
  const guestUrlRaw = str(formData, "guest_url");
  const guestUrl = parseGuestUrl(guestUrlRaw);
  if (isGuest) {
    if (!guestName) {
      return fail("A guest name is required.", { guest_name: "Enter the guest writer's name." });
    }
    if (guestUrlRaw && !guestUrl) {
      return fail("The guest link isn't valid.", {
        guest_url: "Use a full link starting with http:// or https://.",
      });
    }
  }

  // --- Body: rich text wins; markdown is a fallback input mode -------------
  const markdown = isTwoAnswers ? "" : str(formData, "body_markdown");
  const rawHtml = str(formData, "body_html");
  const html = rawHtml || (markdown ? await marked.parse(markdown) : "");
  const twoAnswers = isTwoAnswers
    ? await buildTwoAnswers(supabase, {
        intro: str(formData, "intro_html"),
        answers: [1, 2].map((n) => ({
          authorSlug: str(formData, `answer_${n}_author`),
          html: str(formData, `answer_${n}_html`),
        })),
      })
    : null;
  const bodyHtml = twoAnswers ? twoAnswers.bodyHtml : sanitizeArticleHtml(html);
  const plain = htmlToText(bodyHtml);

  if (intent === "publish" || intent === "schedule") {
    if (!plain) return fail("An empty article can't be published.", { body: "Write something first." });
  }

  // --- Slug: auto-generated from the title, uniqued on collision -----------
  const requestedSlug = slugify(str(formData, "slug") || title);
  const slug = await ensureUniqueSlug(supabase, requestedSlug || "untitled", id || null);

  // --- Status ---------------------------------------------------------------
  /*
   * Scheduling times.
   *
   * A `datetime-local` input submits "2026-08-01T14:30" with no timezone, and
   * `new Date()` on the server would read that as 14:30 *server* time — UTC on
   * Vercel. An editor in Oklahoma scheduling 2pm would publish at 8am their
   * time. So the browser also submits `scheduled_for_iso`, the absolute
   * instant read as Central time, and that wins.
   *
   * The bare field remains the fallback for a no-JS submit, and is read as
   * Central time here too.
   */
  const scheduledIso = str(formData, "scheduled_for_iso");
  const scheduledRaw = scheduledIso || fromSiteInputValue(str(formData, "scheduled_for"));
  const scheduledFor = scheduledRaw ? new Date(scheduledRaw) : null;
  const scheduleFieldPresent = formData.has("scheduled_for");

  // The current status matters when the intent is a plain "save": we must not
  // strand a scheduled article by wiping its date out from under it.
  let existingStatus: ArticleStatus | null = null;
  if (id) {
    const { data: existing } = await supabase
      .from("articles")
      .select("status")
      .eq("id", id)
      .maybeSingle();
    existingStatus = existing?.status ?? null;
  }

  // A two-answer article needs both answers before readers can see it, and has
  // to keep them while it is live or about to be.
  const goesLive =
    intent === "publish" ||
    intent === "schedule" ||
    (intent === "save" && (existingStatus === "published" || existingStatus === "scheduled"));
  if (twoAnswers && goesLive) {
    const problem = twoAnswersProblem(parseTwoAnswers("two_answers", twoAnswers.row)!);
    if (problem) return fail(`${problem} Nothing was saved.`, { body: problem });
  }

  // --- Series: optional, and always with a part number ---------------------
  const seriesId = str(formData, "series") || null;
  const seriesPart = seriesId ? parsePart(str(formData, "series_part")) : null;
  if (seriesId && seriesPart === null) {
    return fail("Give this article a part number in its series.", {
      series_part: "Use a whole number from 1 to 999.",
    });
  }

  let status: ArticleStatus | null = null;
  switch (intent) {
    case "publish":
      if (!canPublish(user.profile.role)) {
        return fail("Contributors can't publish. Save a draft and an editor will review it.");
      }
      status = "published";
      break;
    case "schedule":
      if (!canPublish(user.profile.role)) {
        return fail("Contributors can't schedule. Save a draft and an editor will review it.");
      }
      if (!scheduledFor || Number.isNaN(+scheduledFor)) {
        return fail("Pick a date and time to schedule.", {
          scheduled_for: "Choose when this should go live.",
        });
      }
      if (scheduledFor.getTime() <= Date.now()) {
        return fail("Scheduled time must be in the future.", {
          scheduled_for: "That time has already passed.",
        });
      }
      status = "scheduled";
      break;
    case "submit":
      if (!plain) {
        return fail("There's nothing to review yet.", { body: "Write something first." });
      }
      status = "in_review";
      break;
    case "draft":
      status = "draft";
      break;
    case "archive":
      status = "archived";
      break;
    default:
      status = null; // "save" — leave the existing status alone
  }

  // --- Everything else ------------------------------------------------------
  const excerpt =
    str(formData, "excerpt") || autoExcerpt(twoAnswers ? twoAnswers.excerptHtml : bodyHtml);
  const categorySlug = str(formData, "category");
  // The answers' authors are the byline, in the order they appear.
  const authorSlug = isGuest
    ? ""
    : str(formData, isTwoAnswers ? "answer_1_author" : "author");

  const [categoryId, authorId] = await Promise.all([
    lookupId(supabase, "categories", categorySlug),
    lookupId(supabase, "authors", authorSlug),
  ]);

  // Optional, and only ever one of the chosen category's own. The database
  // enforces the same rule; checking here gives a readable message.
  const subcategoryId = str(formData, "subcategory") || null;
  if (subcategoryId) {
    const { data: match } = categoryId
      ? await supabase
          .from("subcategories")
          .select("id")
          .eq("id", subcategoryId)
          .eq("category_id", categoryId)
          .maybeSingle()
      : { data: null };
    if (!match) {
      return fail("That subcategory doesn't belong to the chosen category. Pick it again.");
    }
  }

  const payload: Partial<ArticleRow> = {
    slug,
    title,
    subtitle: str(formData, "subtitle") || null,
    excerpt,
    body_html: bodyHtml,
    body_markdown: markdown || null,
    category_id: categoryId,
    author_id: authorId,
    updated_by: user.id,
    featured_image_url: str(formData, "featured_image_url") || null,
    featured_image_alt: str(formData, "featured_image_alt"),
    featured_image_caption: str(formData, "featured_image_caption") || null,
    seo_title: str(formData, "seo_title") || null,
    meta_description: str(formData, "meta_description") || null,
    reading_minutes: readingMinutesFor(bodyHtml),
    word_count: countWords(plain),
    region: (str(formData, "region") || null) as ArticleRow["region"],
    is_trending: bool(formData, "is_trending"),
    notify_subscribers: bool(formData, "notify_subscribers"),
  };

  // Same write as category_id: the two must always agree. Left alone when the
  // form didn't send it (a database without migration 0033).
  if (formData.has("subcategory")) payload.subcategory_id = subcategoryId;

  if (formData.has("series")) {
    payload.series_id = seriesId;
    payload.series_part = seriesPart;
  }
  if (hasLayout) Object.assign(payload, layoutColumns(twoAnswers?.row ?? null));

  // Saved with the article itself, so the author is never cleared without the
  // guest being stored. Skipped for staff articles that never had a guest,
  // which keeps them saving on a database without migration 0032.
  if (isGuest) {
    payload.guest_name = guestName;
    payload.guest_url = guestUrl;
    payload.guest_credit = str(formData, "guest_credit") || null;
  } else if (id && formData.has("guest_mode") && (await guestNameOf(supabase, id))) {
    payload.guest_name = null;
    payload.guest_url = null;
    payload.guest_credit = null;
  }

  if (status) payload.status = status;

  /*
   * `scheduled_for` is only meaningful while status is 'scheduled', but it
   * must not be cleared by an unrelated edit. Hitting Save on a scheduled
   * article used to null the date while leaving the status alone, which
   * stranded it forever — publish_due_articles() only matches rows with a
   * non-null due time.
   */
  if (status === "scheduled") {
    payload.scheduled_for = scheduledFor!.toISOString();
  } else if (status) {
    // An explicit move to draft / published / archived retires the schedule.
    payload.scheduled_for = null;
  } else if (existingStatus === "scheduled") {
    if (scheduledFor && !Number.isNaN(+scheduledFor)) {
      // Plain save on a scheduled article: honour any edit to the time.
      payload.scheduled_for = scheduledFor.toISOString();
    } else if (scheduleFieldPresent) {
      // The editor cleared the date. Rather than leave it scheduled with no
      // date — invisible and unpublishable — put it back in drafts.
      payload.status = "draft";
      payload.scheduled_for = null;
    }
  } else if (scheduleFieldPresent && !scheduledFor) {
    payload.scheduled_for = null;
  }

  // Publishing an article that was previously live keeps its original date;
  // the DB trigger stamps published_at the first time only.
  if (status === "draft" || status === "archived" || status === "in_review") {
    payload.published_at = null;
  }

  let articleId = id;

  if (id) {
    const { error } = await supabase.from("articles").update(payload).eq("id", id);
    if (error) return fail(friendlyDbError(error.message));
  } else {
    payload.created_by = user.id;
    const { data, error } = await supabase
      .from("articles")
      .insert(payload)
      .select("id")
      .single();
    if (error || !data) return fail(friendlyDbError(error?.message ?? "Could not create article."));
    articleId = data.id;
  }

  await syncTags(supabase, articleId, str(formData, "tags"));

  // Co-authors and tagged contributors. Only when the editor sent the fields,
  // so a form that doesn't show them can't wipe them by omission. The article
  // itself is already saved by now, so a problem here is reported, not fatal.
  let bylineNote = "";
  if (formData.has("bylines_present")) {
    const coAuthors = uniqueSlugs(
      isGuest ? [] : isTwoAnswers ? [str(formData, "answer_2_author")] : formData.getAll("coauthors"),
      [authorSlug]
    );
    const featuring = uniqueSlugs(formData.getAll("featuring"), [authorSlug, ...coAuthors]);
    const problem =
      (await syncAuthorLinks(supabase, "article_coauthors", articleId, coAuthors)) ??
      (await syncAuthorLinks(supabase, "article_mentions", articleId, featuring));
    if (problem) bylineNote = ` ${problem}`;
  }

  // Allowed, but worth saying: the editor's own warning can't see a number
  // someone else took while this was open.
  if (seriesId && seriesPart) {
    const { data: sharing } = await supabase
      .from("articles")
      .select("title")
      .eq("series_id", seriesId)
      .eq("series_part", seriesPart)
      .neq("id", articleId)
      .limit(1);
    if (sharing?.length) {
      bylineNote += ` Part ${seriesPart} is also used by “${sharing[0].title}”.`;
    }
  }

  /*
   * Snapshot the prose on every save. Cheap (a few kilobytes of text), and it
   * is the difference between "I pasted over three paragraphs" being an
   * annoyance and being a rewrite. Autosaves are pruned to the last twenty by
   * a trigger; these deliberate saves are kept.
   */
  await snapshotRevision(supabase, articleId, user.id, status === "published" ? "publish" : "manual", {
    title,
    subtitle: payload.subtitle ?? null,
    excerpt,
    body_html: bodyHtml,
    body_markdown: markdown || null,
    word_count: payload.word_count ?? 0,
    ...(hasLayout ? layoutColumns(twoAnswers?.row ?? null) : {}),
  });

  // Submitting for review opens the thread the desk will answer in.
  if (status === "in_review") {
    await supabase.from("editorial_notes").insert({
      article_id: articleId,
      author_id: user.id,
      kind: "submitted",
      body: str(formData, "review_note"),
    });
  }

  // The reader-facing "Updated" time lives in its own column (migration
  // 0021). Saved apart from the article, like the announcement audience
  // below, so a database without the column still saves the story.
  if (formData.has("display_updated_present")) {
    const raw = str(formData, "display_updated_at_iso");
    const parsed = raw ? new Date(raw) : null;
    const displayUpdatedAt = parsed && !Number.isNaN(+parsed) ? parsed.toISOString() : null;
    const { error: updatedError } = await supabase
      .from("articles")
      .update({ display_updated_at: displayUpdatedAt })
      .eq("id", articleId);
    if (updatedError && displayUpdatedAt) {
      bylineNote += " Couldn't save the Updated time — run migration 0021.";
    }
  }

  // Correction note (migration 0027), saved apart like the Updated time.
  // The date is stamped only when the text actually changes, so re-saving
  // a story for an unrelated edit doesn't move it.
  if (formData.has("correction_present")) {
    const note = str(formData, "correction_note").trim();
    const original = str(formData, "correction_original").trim();
    if (note !== original) {
      const { error: correctionError } = await supabase
        .from("articles")
        .update({
          correction_note: note || null,
          correction_at: note ? new Date().toISOString() : null,
        })
        .eq("id", articleId);
      if (correctionError) {
        bylineNote += note.length > 1000
          ? " The correction is over 1,000 characters and wasn't saved."
          : " Couldn't save the correction — run migration 0027.";
      }
    }
  }

  // News / Opinion / press label (migration 0022). Saved apart from the
  // article, like the Updated time, so a database without it still saves.
  if (formData.has("content_type_present")) {
    const rawType = str(formData, "content_type");
    const contentType = isContentType(rawType) ? rawType : null;
    const contentSource =
      contentType === "press" ? str(formData, "content_source") || null : null;
    const { error: typeError } = await supabase
      .from("articles")
      .update({ content_type: contentType, content_source: contentSource })
      .eq("id", articleId);
    if (typeError && contentType) {
      bylineNote += " Couldn't save the content type — run migration 0022.";
    }
  }

  refreshPublicSite();
  revalidatePath("/admin/articles");
  revalidatePath("/admin/review");

  // Announcement audience lives in its own column (migration 0020). Saved
  // apart from the article so a database without it still saves normally.
  const audience = audienceFrom(formData);
  if (audience) {
    const { error: audienceError } = await supabase
      .from("articles")
      .update({ notify_audience: audience })
      .eq("id", articleId);
    if (audienceError && audience === "all") {
      bylineNote += " Couldn't save \"All subscribers\" — run migration 0020. Announcements will go to the author's subscribers.";
    }
  }

  // --- Optional subscriber announcement ------------------------------------
  let emailNote = "";
  if (status === "published" && bool(formData, "notify_subscribers")) {
    emailNote = " " + (await announceIfUnsent(articleId, user.id, audience)).message;
  }

  if (!id) {
    // First save of a new article: move to its permanent edit URL.
    redirect(
      `/admin/articles/${articleId}?saved=1${
        bylineNote ? `&notice=${encodeURIComponent(`Saved.${bylineNote}`)}` : ""
      }`
    );
  }

  const verb =
    status === "published"
      ? "Published"
      : status === "scheduled"
        ? `Scheduled for ${scheduledFor ? formatDateTime(scheduledFor) : ""} Central`
        : status === "archived"
          ? "Archived"
          : status === "in_review"
            ? "Sent to the desk for review"
            : status === "draft"
              ? "Moved to drafts"
              : "Saved";

  return ok(`${verb}.${emailNote}${bylineNote}`, { articleId });
}

// ---------------------------------------------------------------------------
// Status shortcuts used by the article list
// ---------------------------------------------------------------------------

export async function setArticleStatus(
  articleId: string,
  status: ArticleStatus
): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return fail("Not signed in.");
  if ((status === "published" || status === "scheduled") && !canPublish(user.profile.role)) {
    return fail("Only editors and administrators can publish.");
  }

  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase is not configured.");

  if (status === "published" || status === "scheduled") {
    // `*`, so a database without migration 0034 has nothing to check.
    const { data: row } = await supabase
      .from("articles")
      .select("*")
      .eq("id", articleId)
      .maybeSingle();
    const twoAnswers = parseTwoAnswers(row?.layout, row?.two_answers);
    const problem = twoAnswers && twoAnswersProblem(twoAnswers);
    if (problem) return fail(`${problem} Open the article to finish it.`);
  }

  const patch: Partial<ArticleRow> = { status, updated_by: user.id };
  if (status === "draft" || status === "archived") patch.published_at = null;
  if (status !== "scheduled") patch.scheduled_for = null;

  const { error } = await supabase.from("articles").update(patch).eq("id", articleId);
  if (error) return fail(friendlyDbError(error.message));

  refreshPublicSite();
  revalidatePath("/admin/articles");
  return ok(status === "published" ? "Published." : `Moved to ${status}.`);
}

export async function deleteArticle(articleId: string): Promise<ActionState> {
  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase is not configured.");

  const { error } = await supabase.from("articles").delete().eq("id", articleId);
  if (error) return fail(friendlyDbError(error.message));

  refreshPublicSite();
  revalidatePath("/admin/articles");
  return ok("Article deleted.");
}

/** Form-action wrappers so buttons in the list can post without JS. */
export async function setArticleStatusForm(formData: FormData) {
  const id = String(formData.get("id"));
  const result = await setArticleStatus(id, String(formData.get("status")) as ArticleStatus);
  // The list has nowhere to show an error; the article's own page does.
  if (!result.ok) redirect(`/admin/articles/${id}?notice=${encodeURIComponent(result.message)}`);
}

export async function deleteArticleForm(formData: FormData) {
  await deleteArticle(String(formData.get("id")));
  redirect("/admin/articles?deleted=1");
}

// ---------------------------------------------------------------------------
// Newsletter announcement
// ---------------------------------------------------------------------------

/**
 * Sends the announcement for an article, unless one already went out.
 * `notified_at` is the guard — set it before the send so a double-submit or a
 * retried request can't produce two blasts.
 */
/** The audience radio from the editor, if the form sent one. */
function audienceFrom(formData: FormData): NotifyAudience | null {
  const value = formData.get("notify_audience");
  return value === "all" || value === "author" ? value : null;
}

async function announceIfUnsent(
  articleId: string,
  userId: string,
  audienceOverride: NotifyAudience | null = null
) {
  const supabase = await createServerSupabase();
  if (!supabase) return { ok: false, message: "Supabase is not configured." };

  const { data: article } = await supabase
    .from("articles")
    .select(
      `id, slug, title, excerpt, published_at, notified_at, reading_minutes, author_id,
       featured_image_url, featured_image_alt,
       category:categories(slug, name),
       author:authors!articles_author_id_fkey(name)`
    )
    .eq("id", articleId)
    .single();

  if (!article) return { ok: false, message: "Article not found." };
  if (article.notified_at) {
    return { ok: true, message: "Subscribers were already notified about this article." };
  }

  const category = article.category as unknown as { slug: string; name: string } | null;
  const author = article.author as unknown as { name: string } | null;

  // Co-written pieces credit everyone. A database without migration 0018
  // returns an error here, which just leaves the single byline.
  const { data: coRows } = await supabase
    .from("article_coauthors")
    .select("position, author_id, author:authors(name)")
    .eq("article_id", articleId)
    .order("position");
  const coAuthors = (coRows ?? []) as unknown as {
    author_id: string;
    author: { name: string } | null;
  }[];
  const guestName = await guestNameOf(supabase, articleId);
  // Only readers following someone on the byline are emailed.
  const authorIds = [article.author_id, ...coAuthors.map((r) => r.author_id)].filter(
    (id): id is string => Boolean(id)
  );
  const authorName =
    guestName ?? joinNames([author?.name, ...coAuthors.map((r) => r.author?.name)]);

  // The form's choice wins; otherwise what was saved on the row. Defaults to
  // the byline's followers, including before migration 0020 has run.
  let audience = audienceOverride;
  if (!audience) {
    const { data: saved } = await supabase
      .from("articles")
      .select("notify_audience")
      .eq("id", articleId)
      .maybeSingle();
    audience = (saved as { notify_audience?: NotifyAudience } | null)?.notify_audience ?? "author";
  }

  // Checked before the send is stamped, so "All subscribers" can still be used.
  if (guestName && audience !== "all") {
    return {
      ok: false,
      message: "No announcement sent: guest writers have no subscribers. Choose \"All subscribers\" to send one.",
    };
  }

  await supabase.from("articles").update({ notified_at: new Date().toISOString() }).eq("id", articleId);

  const result = await sendArticleAnnouncement({
    articleId: article.id,
    sentBy: userId,
    authorIds: audience === "all" ? null : authorIds,
    title: article.title,
    excerpt: article.excerpt,
    url: `${emailConfig.siteUrl}/article/${category?.slug ?? "local-news"}/${article.slug}`,
    imageUrl: article.featured_image_url,
    imageAlt: article.featured_image_alt ?? article.title,
    authorName,
    publishedAt: article.published_at ?? new Date().toISOString(),
    categoryName: category?.name ?? null,
    categorySlug: category?.slug ?? null,
    readingMinutes: article.reading_minutes ?? undefined,
  });

  // Nothing actually went out — clear the guard so it can be retried.
  if (!result.ok && result.sent === 0) {
    await supabase.from("articles").update({ notified_at: null }).eq("id", articleId);
  }

  return result;
}

/** "Send announcement now" button on the edit screen. */
export async function sendAnnouncementForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !canPublish(user.profile.role)) return;
  const id = String(formData.get("id"));
  const result = await announceIfUnsent(id, user.id, audienceFrom(formData));
  redirect(`/admin/articles/${id}?notice=${encodeURIComponent(result.message)}`);
}

// ---------------------------------------------------------------------------
// Review workflow
// ---------------------------------------------------------------------------

/**
 * An editor's verdict on a piece sitting in the review queue.
 *
 *   publish  — approve it and put it live, recording the approval in the thread
 *   changes  — send it back to the writer with a note saying why
 *   comment  — say something without changing the state
 *
 * A change request must carry a note. "Send it back" with no reason is the
 * single most demoralising thing an editor can do to a contributor, and it is
 * cheap to make impossible.
 */
export async function reviewDecisionForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return;

  const articleId = String(formData.get("id"));
  const decision = String(formData.get("decision"));
  const note = String(formData.get("note") ?? "").trim();
  const back = String(formData.get("return_to") ?? "/admin/review");

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const staff = canPublish(user.profile.role);

  // A comment is open to anyone who can see the thread — RLS decides that, and
  // it is how a writer answers a change request.
  if (decision === "comment") {
    if (!note) redirect(`${back}?notice=${encodeURIComponent("Write something first.")}`);
    await supabase.from("editorial_notes").insert({
      article_id: articleId,
      author_id: user.id,
      kind: "comment",
      body: note,
    });
    revalidatePath(back);
    redirect(back);
  }

  if (!staff) {
    redirect(`${back}?notice=${encodeURIComponent("Only editors can approve or return a piece.")}`);
  }

  if (decision === "changes") {
    if (!note) {
      redirect(
        `${back}?notice=${encodeURIComponent("Say what needs changing — a bare rejection isn't useful.")}`
      );
    }
    await supabase
      .from("articles")
      .update({ status: "draft", updated_by: user.id })
      .eq("id", articleId);
    await supabase.from("editorial_notes").insert({
      article_id: articleId,
      author_id: user.id,
      kind: "changes_requested",
      body: note,
    });
  } else if (decision === "publish") {
    // Publish first: a refusal must not leave an approval in the thread.
    const result = await setArticleStatus(articleId, "published");
    if (!result.ok) {
      redirect(`${back}?notice=${encodeURIComponent(result.message)}`);
    }
    await supabase.from("editorial_notes").insert({
      article_id: articleId,
      author_id: user.id,
      kind: "approved",
      body: note,
    });
  }

  refreshPublicSite();
  revalidatePath("/admin/review");
  revalidatePath("/admin/articles");
  redirect(back);
}

/** Marks a note as dealt with, so the thread shows what is still outstanding. */
export async function resolveNoteForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !canPublish(user.profile.role)) return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  await supabase
    .from("editorial_notes")
    .update({ resolved_at: new Date().toISOString() })
    .eq("id", String(formData.get("note_id")));

  revalidatePath(String(formData.get("return_to") ?? "/admin/review"));
}

// ---------------------------------------------------------------------------
// Revisions
// ---------------------------------------------------------------------------

interface RevisionBody {
  title: string;
  subtitle: string | null;
  excerpt: string;
  body_html: string;
  body_markdown: string | null;
  word_count: number;
  /** Left out on a database without migration 0034. */
  layout?: ArticleLayout;
  two_answers?: TwoAnswersRow | null;
}

async function snapshotRevision(
  supabase: Supa,
  articleId: string,
  userId: string,
  kind: "autosave" | "manual" | "publish",
  body: RevisionBody
) {
  // Best-effort: a failure to record history must never fail the save itself.
  const { error } = await supabase
    .from("article_revisions")
    .insert({ article_id: articleId, created_by: userId, kind, ...body });
  if (error) console.error("[revisions] snapshot failed:", error.message);
}

/**
 * Called by the editor every half minute while there are unsaved changes.
 *
 * On a draft or a piece under review it also writes the body back to the
 * article, which is what "autosave" is expected to mean. On anything the
 * public can see it records the snapshot and stops there — a background timer
 * must never rewrite a live story out from under its readers. The editor says
 * which of the two happened.
 */
export async function autosaveArticle(input: {
  id: string;
  title: string;
  subtitle: string;
  excerpt: string;
  bodyHtml: string;
  bodyMarkdown: string;
  /** Null for Standard; left out on a database without migration 0034. */
  twoAnswers?: TwoAnswersInput | null;
}): Promise<{ ok: boolean; savedToArticle: boolean; at: string; message?: string }> {
  const at = new Date().toISOString();
  const user = await getSessionUser();
  if (!user || !canWrite(user.profile.role)) {
    return { ok: false, savedToArticle: false, at, message: "Not signed in." };
  }

  const supabase = await createServerSupabase();
  if (!supabase || !input.id) {
    return { ok: false, savedToArticle: false, at, message: "Nothing to save yet." };
  }

  const twoAnswers = input.twoAnswers ? await buildTwoAnswers(supabase, input.twoAnswers) : null;
  const bodyHtml = twoAnswers ? twoAnswers.bodyHtml : sanitizeArticleHtml(input.bodyHtml);
  const plain = htmlToText(bodyHtml);

  const { data: existing } = await supabase
    .from("articles")
    .select("status")
    .eq("id", input.id)
    .maybeSingle();

  const body: RevisionBody = {
    title: input.title,
    subtitle: input.subtitle || null,
    excerpt: input.excerpt,
    body_html: bodyHtml,
    body_markdown: input.bodyMarkdown || null,
    word_count: countWords(plain),
    ...(input.twoAnswers !== undefined ? layoutColumns(twoAnswers?.row ?? null) : {}),
  };

  await snapshotRevision(supabase, input.id, user.id, "autosave", body);

  const editable = existing?.status === "draft" || existing?.status === "in_review";
  if (!editable) return { ok: true, savedToArticle: false, at };

  const { error } = await supabase
    .from("articles")
    .update({
      title: input.title || "Untitled",
      subtitle: body.subtitle,
      excerpt: input.excerpt,
      body_html: bodyHtml,
      body_markdown: body.body_markdown,
      word_count: body.word_count,
      reading_minutes: readingMinutesFor(bodyHtml),
      updated_by: user.id,
      ...(input.twoAnswers !== undefined ? layoutColumns(twoAnswers?.row ?? null) : {}),
      // The byline moves with the answers, so the two can never disagree.
      ...(twoAnswers ? bylineColumns(twoAnswers.row) : {}),
    })
    .eq("id", input.id);

  if (!error && twoAnswers) await syncSecondAnswerAuthor(supabase, input.id, twoAnswers.row);
  if (error) return { ok: false, savedToArticle: false, at, message: friendlyDbError(error.message) };
  return { ok: true, savedToArticle: true, at };
}

/**
 * Puts an old version back. The current text is snapshotted first, so
 * restoring is itself undoable — the operation people reach for when something
 * has already gone wrong should not be able to make it worse.
 */
export async function restoreRevisionForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !canWrite(user.profile.role)) return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const revisionId = String(formData.get("revision_id"));
  const articleId = String(formData.get("id"));

  const [{ data: revision }, { data: current }] = await Promise.all([
    supabase.from("article_revisions").select("*").eq("id", revisionId).maybeSingle(),
    supabase.from("articles").select("*").eq("id", articleId).maybeSingle(),
  ]);

  if (!revision || revision.article_id !== articleId) {
    redirect(`/admin/articles/${articleId}?notice=${encodeURIComponent("That version is gone.")}`);
  }

  if (current) {
    await snapshotRevision(supabase, articleId, user.id, "manual", {
      title: current.title,
      subtitle: current.subtitle,
      excerpt: current.excerpt,
      body_html: current.body_html,
      body_markdown: current.body_markdown,
      word_count: current.word_count,
      ...(current.layout
        ? { layout: current.layout, two_answers: current.two_answers ?? null }
        : {}),
    });
  }

  // A version saved before layouts existed has none, and was Standard.
  const answers = revision.layout === "two_answers" ? (revision.two_answers ?? null) : null;
  if (answers && (current?.status === "published" || current?.status === "scheduled")) {
    const problem = twoAnswersProblem(parseTwoAnswers("two_answers", answers)!);
    if (problem) {
      redirect(
        `/admin/articles/${articleId}?notice=${encodeURIComponent(
          `That version isn't finished, and this article is live or scheduled. ${problem}`
        )}`
      );
    }
  }

  const { error } = await supabase
    .from("articles")
    .update({
      title: revision.title,
      subtitle: revision.subtitle,
      excerpt: revision.excerpt,
      body_html: revision.body_html,
      body_markdown: revision.body_markdown,
      word_count: revision.word_count,
      reading_minutes: readingMinutesFor(revision.body_html),
      updated_by: user.id,
      ...(current?.layout ? layoutColumns(answers) : {}),
      ...(answers ? bylineColumns(answers) : {}),
    })
    .eq("id", articleId);
  if (!error && answers) await syncSecondAnswerAuthor(supabase, articleId, answers);

  refreshPublicSite();
  redirect(
    `/admin/articles/${articleId}?notice=${encodeURIComponent(
      error
        ? friendlyDbError(error.message)
        : `Restored the version from ${formatDateTime(revision.created_at)}. The text you replaced is still in the history.`
    )}`
  );
}

/** Invalidates every preview link that has been shared for this article. */
export async function rotatePreviewTokenForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !canWrite(user.profile.role)) return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const articleId = String(formData.get("id"));
  await supabase
    .from("articles")
    .update({ preview_token: crypto.randomUUID() })
    .eq("id", articleId);

  redirect(
    `/admin/articles/${articleId}?notice=${encodeURIComponent(
      "New preview link generated. The old one no longer works."
    )}`
  );
}

// ---------------------------------------------------------------------------
// Media library
// ---------------------------------------------------------------------------

/**
 * Rewrites an image's alt text.
 *
 * Only the description, deliberately: the file, its URL, and its storage path
 * are what other articles already point at, and letting the library edit those
 * would break pages that are already published.
 */
export async function updateMediaAltText(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user || !canWrite(user.profile.role)) return fail("You don't have permission.");

  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase is not configured.");

  const { error } = await supabase
    .from("media")
    .update({ alt_text: str(formData, "alt_text").slice(0, 500) })
    .eq("id", str(formData, "id"));

  if (error) return fail(friendlyDbError(error.message));

  revalidatePath("/admin/media");
  return ok("Saved.");
}

// ---------------------------------------------------------------------------
// Letters to the editor (moderation)
// ---------------------------------------------------------------------------

export async function moderateLetterForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !canPublish(user.profile.role)) return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const status = String(formData.get("status"));
  if (!["pending", "approved", "rejected"].includes(status)) return;

  await supabase
    .from("letters")
    .update({
      status: status as "pending" | "approved" | "rejected",
      moderated_by: user.id,
      moderated_at: new Date().toISOString(),
      editor_note: String(formData.get("editor_note") ?? "").trim() || null,
    })
    .eq("id", String(formData.get("id")));

  refreshPublicSite();
  revalidatePath("/admin/letters");
}

// ---------------------------------------------------------------------------
// Team management (admin only)
// ---------------------------------------------------------------------------

export async function inviteTeamMember(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user || user.profile.role !== "admin") return fail("Administrators only.");

  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase is not configured.");

  const email = str(formData, "email").toLowerCase();
  const role = str(formData, "role") as UserRole;

  if (!email.includes("@")) return fail("Enter a valid email address.", { email: "Invalid email." });
  if (!["admin", "editor", "contributor", "reader"].includes(role)) {
    return fail("Pick a role.");
  }

  const { error } = await supabase
    .from("admin_allowlist")
    .upsert({ email, role, invited_by: user.id }, { onConflict: "email" });
  if (error) return fail(friendlyDbError(error.message));

  // If they already have an account, apply the new role immediately.
  await supabase.from("profiles").update({ role }).eq("email", email);

  revalidatePath("/admin/team");
  return ok(
    `${email} is allowlisted as ${role}. Create their account in Supabase (Authentication → Users) with a password, then send them to ${emailConfig.siteUrl}/login.`
  );
}

export async function updateTeamRoleForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.profile.role !== "admin") return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const email = String(formData.get("email")).toLowerCase();
  const role = String(formData.get("role")) as UserRole;

  // Don't let an admin strip their own access and lock the newsroom out.
  if (email === user.email.toLowerCase() && role !== "admin") {
    redirect("/admin/team?notice=" + encodeURIComponent("You can't change your own role."));
  }

  await supabase.from("admin_allowlist").update({ role }).eq("email", email);
  await supabase.from("profiles").update({ role }).eq("email", email);
  revalidatePath("/admin/team");
}

export async function revokeTeamMemberForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.profile.role !== "admin") return;

  const supabase = await createServerSupabase();
  if (!supabase) return;

  const email = String(formData.get("email")).toLowerCase();
  if (email === user.email.toLowerCase()) {
    redirect("/admin/team?notice=" + encodeURIComponent("You can't revoke your own access."));
  }

  await supabase.from("admin_allowlist").delete().eq("email", email);
  await supabase.from("profiles").update({ role: "reader" }).eq("email", email);
  revalidatePath("/admin/team");
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Supa = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;

async function lookupId(
  supabase: Supa,
  table: "categories" | "authors",
  slug: string
): Promise<string | null> {
  if (!slug) return null;
  const { data } = await supabase.from(table).select("id").eq("slug", slug).maybeSingle();
  return data?.id ?? null;
}

interface TwoAnswersInput {
  intro: string;
  answers: { authorSlug: string; html: string }[];
}

/**
 * Cleans a two-answer article and works out everything stored for it: the
 * structured column, and the same words joined up for `body_html`.
 */
async function buildTwoAnswers(supabase: Supa, input: TwoAnswersInput) {
  const slugs = input.answers.map((a) => a.authorSlug).filter(Boolean);
  const { data } = slugs.length
    ? await supabase.from("authors").select("id, slug, name").in("slug", slugs)
    : { data: [] };
  const intro = sanitizeArticleHtml(input.intro);
  const answers = input.answers.slice(0, 2).map((a) => {
    const author = data?.find((row) => row.slug === a.authorSlug);
    return {
      author_id: author?.id ?? null,
      name: author?.name ?? "",
      html: sanitizeArticleHtml(a.html),
    };
  });
  const row: TwoAnswersRow = {
    intro,
    answers: answers.map(({ author_id, html }) => ({ author_id, html })),
  };
  return {
    row,
    bodyHtml: joinTwoAnswers(intro, answers),
    // A summary written from the text shouldn't open with a name.
    excerptHtml: joinTwoAnswers(intro, answers.map(({ html }) => ({ name: "", html }))),
  };
}

/** The layout columns for an article or a revision; null means Standard. */
const layoutColumns = (
  row: TwoAnswersRow | null
): { layout: ArticleLayout; two_answers: TwoAnswersRow | null } => ({
  layout: row ? "two_answers" : "standard",
  two_answers: row,
});

/** First answer's author leads the byline, and there is no guest writer. */
const bylineColumns = (row: TwoAnswersRow) => ({
  author_id: row.answers[0].author_id,
  guest_name: null,
  guest_url: null,
  guest_credit: null,
});

/** Makes the second answer's author the only co-author. */
async function syncSecondAnswerAuthor(supabase: Supa, articleId: string, row: TwoAnswersRow) {
  const [first, second] = row.answers.map((a) => a.author_id);
  const id = second !== first ? second : null;
  const { data } = id
    ? await supabase.from("authors").select("slug").eq("id", id).maybeSingle()
    : { data: null };
  await syncAuthorLinks(supabase, "article_coauthors", articleId, data ? [data.slug] : []);
}

/** The guest writer credited on an article, if any. Null before migration 0032. */
async function guestNameOf(supabase: Supa, articleId: string): Promise<string | null> {
  const { data } = await supabase
    .from("articles")
    .select("guest_name")
    .eq("id", articleId)
    .maybeSingle();
  return data?.guest_name ?? null;
}

/** Appends -2, -3, … until the slug is free. */
async function ensureUniqueSlug(
  supabase: Supa,
  base: string,
  currentId: string | null
): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const { data } = await supabase
      .from("articles")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    if (!data || data.id === currentId) return candidate;
  }
  return `${base}-${Date.now()}`;
}

/** Replaces an article's tags with the comma-separated list from the form. */
async function syncTags(supabase: Supa, articleId: string, raw: string) {
  const names = Array.from(
    new Set(
      raw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20)
    )
  );

  await supabase.from("article_tags").delete().eq("article_id", articleId);
  if (names.length === 0) return;

  const rows = names.map((name) => ({ slug: slugify(name), name }));
  const { data: tags } = await supabase
    .from("tags")
    .upsert(rows, { onConflict: "slug" })
    .select("id");

  if (!tags?.length) return;
  await supabase
    .from("article_tags")
    .insert(tags.map((t) => ({ article_id: articleId, tag_id: t.id })));
}

/** Distinct, non-empty slugs from a multi-value field, minus any excluded ones. */
function uniqueSlugs(values: FormDataEntryValue[], exclude: string[]): string[] {
  const skip = new Set(exclude.filter(Boolean));
  return Array.from(
    new Set(values.map((v) => String(v).trim()).filter((v) => v && !skip.has(v)))
  ).slice(0, 10);
}

/**
 * Replaces an article's co-authors or tagged contributors with `slugs`, in
 * order. Returns a message when the database refuses, else null.
 *
 * Contributors may only change these on pieces they can edit; RLS enforces it
 * (migration 0018). A database without that migration has no such tables:
 * nothing is saved, and the editor is told why rather than failing silently.
 */
async function syncAuthorLinks(
  supabase: Supa,
  table: "article_coauthors" | "article_mentions",
  articleId: string,
  slugs: string[]
): Promise<string | null> {
  const found =
    slugs.length === 0
      ? []
      : ((await supabase.from("authors").select("id, slug").in("slug", slugs)).data ?? []);
  const idFor = new Map(found.map((a) => [a.slug, a.id]));
  const rows = slugs
    .map((slug, i) => ({ article_id: articleId, author_id: idFor.get(slug), position: i + 1 }))
    .filter((row): row is { article_id: string; author_id: string; position: number } =>
      Boolean(row.author_id)
    );

  /*
   * Write the new set before removing the old one. A co-author's right to edit
   * comes from their row in article_coauthors; deleting everything first would
   * revoke it mid-save, and the re-insert would then be refused.
   */
  if (rows.length > 0) {
    const { error } = await supabase
      .from(table)
      .upsert(rows, { onConflict: "article_id,author_id" });
    if (error) return describeLinkError(error.message, slugs.length > 0);
  }

  let removal = supabase.from(table).delete().eq("article_id", articleId);
  if (rows.length > 0) {
    removal = removal.not("author_id", "in", `(${rows.map((r) => r.author_id).join(",")})`);
  }
  const { error } = await removal;
  return error ? describeLinkError(error.message, slugs.length > 0) : null;
}

function describeLinkError(message: string, hadSelection: boolean): string | null {
  if (/does not exist|schema cache/i.test(message)) {
    // The 0018 migration hasn't run. Only worth mentioning if they picked someone.
    return hadSelection
      ? "Article saved, but co-authors and Featuring need the 0018 database update first."
      : null;
  }
  return friendlyDbError(message);
}

/** Turns Postgres errors into something an editor can act on. */
function friendlyDbError(message: string): string {
  if (/guest_(name|url|credit).*(schema cache|does not exist)/.test(message)) {
    return "Guest writers need migration 0032. Nothing was saved.";
  }
  if (/(series_|layout|two_answers).*(schema cache|does not exist)/.test(message)) {
    return "Series and layouts need migration 0034. Nothing was saved.";
  }
  if (message.includes("Only administrators and editors can publish")) {
    return "Only editors and administrators can publish. Your draft was not changed.";
  }
  if (message.includes("duplicate key") && message.includes("slug")) {
    return "Another article already uses that URL slug. Try a different one.";
  }
  if (message.includes("row-level security")) {
    return "You don't have permission to make that change.";
  }
  return message;
}
