"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import NextImage from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  ImagePlus,
  Loader2,
  Send,
  SendHorizonal,
  Trash2,
} from "lucide-react";
import { saveArticle, sendAnnouncementForm, type ActionState } from "@/app/admin/actions";
import { RichTextEditor } from "./rich-text-editor";
import { useImageUpload } from "./use-image-upload";
import { useAutosave } from "./use-autosave";
import { CopyLink } from "./copy-link";
import { StatusBadge } from "./status-badge";
import { autoExcerpt, htmlToText, readingMinutesFor, slugify } from "@/lib/richtext";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  formatTime,
  fromSiteInputValue,
  toSiteInputValue,
} from "@/lib/dates";
import type { ArticleStatus } from "@/lib/supabase/types";
import { nextPart, parsePart, partConflicts, partLabel, type UsedPart } from "@/lib/content/series";
import { joinTwoAnswers } from "@/lib/content/two-answers";
import {
  readerLabel,
  deriveContentType,
  isContentType,
  type ContentType,
} from "@/lib/content/content-type";

export interface EditorArticle {
  id?: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  bodyHtml: string;
  bodyMarkdown: string;
  status: ArticleStatus;
  publishedAt: string | null;
  scheduledFor: string | null;
  categorySlug: string;
  /** Row id of the optional subcategory; "" for none. */
  subcategoryId: string;
  authorSlug: string;
  /** Further bylines, in order, for co-written pieces. */
  coAuthorSlugs: string[];
  /** Contributors tagged on the piece ("Featuring"). */
  featuredSlugs: string[];
  featuredImageUrl: string;
  featuredImageAlt: string;
  featuredImageCaption: string;
  seoTitle: string;
  metaDescription: string;
  tags: string[];
  region: string;
  isTrending: boolean;
  notifySubscribers: boolean;
  /** Byline followers only, or every confirmed subscriber. */
  notifyAudience: "author" | "all";
  notifiedAt: string | null;
  updatedAt?: string | null;
  /** The "Updated" time shown to readers; null shows none. */
  displayUpdatedAt?: string | null;
  /** Correction note shown at the end of the story; "" for none. */
  correctionNote: string;
  /** When the note last changed; stamped on save. */
  correctionAt?: string | null;
  /** News, Opinion or press. Null until set: the editor then suggests one. */
  contentType: ContentType | null;
  /** For press: the organization in "From <organization>". */
  contentSource: string;
  /** Guest writer credited instead of an author; "" for none. */
  guestName: string;
  guestUrl: string;
  guestCredit: string;
  /** The series this belongs to; "" for none. */
  seriesId: string;
  seriesPart: number | null;
  /** The Two answers text, in display order. Null for the Standard layout. */
  twoAnswers: { intro: string; answers: { authorSlug: string; html: string }[] } | null;
  /** Powers the shareable /preview/<token> link. */
  previewToken?: string | null;
}

interface Option {
  slug: string;
  name: string;
  /** Authors only: drives the suggested content type. */
  role?: string | null;
}

interface SubcategoryOption {
  id: string;
  name: string;
  categorySlug: string;
}

export interface SeriesOption {
  id: string;
  title: string;
  plannedParts: number | null;
  archived: boolean;
}

const BLANK_ANSWERS = [
  { authorSlug: "", html: "" },
  { authorSlug: "", html: "" },
];

const initialState: ActionState = { ok: true, message: "" };

export function ArticleEditor({
  article,
  categories,
  subcategories,
  authors,
  canPublish,
  authorSubscriberCounts,
  subscriberCount,
  emailReady,
  series,
  usedParts,
}: {
  article: EditorArticle;
  categories: Option[];
  /** Every subcategory of every category, empty ones included. */
  subcategories: SubcategoryOption[];
  authors: Option[];
  canPublish: boolean;
  /** Confirmed followers per author slug. Announcements only reach these. */
  authorSubscriberCounts: Record<string, number>;
  /** Every confirmed subscriber, for the "All subscribers" audience. */
  subscriberCount: number;
  emailReady: boolean;
  /** Null before migration 0034: no Series or Layout controls. */
  series: SeriesOption[] | null;
  /** Part numbers already taken, drafts included. */
  usedParts: UsedPart[];
}) {
  const [state, formAction, pending] = useActionState(saveArticle, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  // React resets a form after its action runs, which put dropdowns and
  // checkboxes back to what they were when the page loaded, and the next save
  // stored those old values. A native listener, because React's own onReset
  // doesn't fire for this reset.
  useEffect(() => {
    const form = formRef.current;
    const keepEdits = (e: Event) => {
      e.preventDefault();
      // The one field that should still clear: a note is sent once.
      const note = form?.elements.namedItem("review_note");
      if (note instanceof HTMLTextAreaElement) note.value = "";
    };
    form?.addEventListener("reset", keepEdits);
    return () => form?.removeEventListener("reset", keepEdits);
  }, []);

  const [title, setTitle] = useState(article.title);
  // The slug tracks the headline until an editor types their own, after which
  // it's theirs. Derived during render rather than synced in an effect.
  const [slugOverride, setSlugOverride] = useState<string | null>(
    article.slug || null
  );
  const slug = slugOverride ?? slugify(title);
  const [bodyHtml, setBodyHtml] = useState(article.bodyHtml);
  const [excerpt, setExcerpt] = useState(article.excerpt);
  const [seoTitle, setSeoTitle] = useState(article.seoTitle);
  const [metaDescription, setMetaDescription] = useState(article.metaDescription);
  const [imageUrl, setImageUrl] = useState(article.featuredImageUrl);
  const [imageAlt, setImageAlt] = useState(article.featuredImageAlt);
  const [notify, setNotify] = useState(article.notifySubscribers);
  const [audience, setAudience] = useState(article.notifyAudience);
  // Date fields are entered in Central time, the paper's clock, wherever the
  // editor's laptop is, and sent to the server as absolute UTC instants.
  const [scheduledFor, setScheduledFor] = useState(toSiteInputValue(article.scheduledFor));
  const scheduledForIso = useMemo(() => fromSiteInputValue(scheduledFor), [scheduledFor]);
  const [displayUpdated, setDisplayUpdated] = useState(
    toSiteInputValue(article.displayUpdatedAt)
  );
  const displayUpdatedIso = useMemo(() => fromSiteInputValue(displayUpdated), [displayUpdated]);
  const [correction, setCorrection] = useState(article.correctionNote);
  const [intent, setIntent] = useState("save");
  const [markdownMode, setMarkdownMode] = useState(false);
  const [markdown, setMarkdown] = useState(article.bodyMarkdown);

  const { upload, uploading, error: uploadError } = useImageUpload();

  const [subtitle, setSubtitle] = useState(article.subtitle);

  // The lead byline can't also be a co-author or tagged, and a co-author
  // can't also be tagged, so the lists below filter on each other.
  const [leadSlug, setLeadSlug] = useState(article.authorSlug);
  const [coAuthors, setCoAuthors] = useState<string[]>(article.coAuthorSlugs);

  // A guest writer replaces the author and co-authors. The staff choices stay
  // in state, so unticking the box brings them back.
  const [isGuest, setIsGuest] = useState(Boolean(article.guestName));
  const [guestName, setGuestName] = useState(article.guestName);
  const [guestUrl, setGuestUrl] = useState(article.guestUrl);
  const [guestCredit, setGuestCredit] = useState(article.guestCredit);

  // Layout. In Two answers the intro and answers replace the single body, and
  // their authors replace the Author and Co-authors choices.
  const [isTwoAnswers, setIsTwoAnswers] = useState(Boolean(article.twoAnswers));
  const [intro, setIntro] = useState(article.twoAnswers?.intro ?? "");
  const [answers, setAnswers] = useState(article.twoAnswers?.answers ?? BLANK_ANSWERS);
  // The Standard body made from the answers, so that switching straight back
  // restores them rather than putting everything in the intro.
  const [joinedBody, setJoinedBody] = useState<string | null>(null);
  const setAnswer = (i: number, patch: Partial<(typeof answers)[number]>) =>
    setAnswers((list) => list.map((a, n) => (n === i ? { ...a, ...patch } : a)));
  const joined = useMemo(
    () =>
      joinTwoAnswers(
        intro,
        answers.map((a) => ({
          name: authors.find((o) => o.slug === a.authorSlug)?.name ?? "",
          html: a.html,
        }))
      ),
    [intro, answers, authors]
  );
  const fullHtml = isTwoAnswers ? joined : bodyHtml;

  function changeLayout(next: "standard" | "two_answers") {
    if ((next === "two_answers") === isTwoAnswers) return;
    if (next === "two_answers") {
      if (joinedBody === null || joinedBody !== bodyHtml) {
        // The text so far becomes the shared intro; move it from there.
        setIntro(bodyHtml);
        setAnswers([
          { authorSlug: isGuest ? "" : leadSlug, html: "" },
          { authorSlug: isGuest ? "" : (coAuthors[0] ?? ""), html: "" },
        ]);
      }
    } else {
      setBodyHtml(joined);
      setJoinedBody(joined);
      // Keep crediting both writers, if any were chosen.
      const [first, ...rest] = answers.map((a) => a.authorSlug).filter(Boolean);
      if (first) {
        setIsGuest(false);
        setLeadSlug(first);
        setCoAuthors(rest);
      }
    }
    setIsTwoAnswers(next === "two_answers");
  }

  // Series. Archived ones stay out of the list, except the one already chosen.
  const [seriesId, setSeriesId] = useState(article.seriesId);
  const [seriesPart, setSeriesPart] = useState(article.seriesPart?.toString() ?? "");
  const seriesOptions = (series ?? []).filter((s) => !s.archived || s.id === article.seriesId);
  const chosenSeries = series?.find((s) => s.id === seriesId);
  const partNumber = parsePart(seriesPart);
  const partClash =
    seriesId && partNumber ? partConflicts(seriesId, partNumber, usedParts, article.id)[0] : undefined;

  // Everyone on the byline, lead first.
  const bylineSlugs = isTwoAnswers
    ? answers.map((a) => a.authorSlug).filter(Boolean)
    : [leadSlug, ...coAuthors];
  const guestByline = isGuest && !isTwoAnswers;

  // Content type: suggested from the section and lead author until an editor
  // picks one (or the article already has one saved).
  const [categorySlug, setCategorySlug] = useState(article.categorySlug);
  const [subcategoryId, setSubcategoryId] = useState(article.subcategoryId);
  const subcategoryOptions = subcategories.filter((s) => s.categorySlug === categorySlug);
  const [typeChoice, setTypeChoice] = useState<ContentType | null>(article.contentType);
  const [contentSource, setContentSource] = useState(article.contentSource);
  const leadAuthor = guestByline ? undefined : authors.find((a) => a.slug === bylineSlugs[0]);
  const bylineName = guestByline ? guestName : leadAuthor?.name;
  const suggestedType = deriveContentType({
    categorySlug,
    authorRole: leadAuthor?.role,
    authorName: bylineName,
  });
  const contentType = typeChoice ?? suggestedType.type;
  // Followers can overlap across co-authors, so with a shared byline this is
  // an upper bound; the send itself de-duplicates.
  const followerCount = bylineSlugs.reduce(
    (sum, slug) => sum + (authorSubscriberCounts[slug] ?? 0),
    0
  );
  const [featuring, setFeaturing] = useState<string[]>(article.featuredSlugs);

  const stats = useMemo(() => {
    const text = htmlToText(fullHtml);
    const words = text ? text.trim().split(/\s+/).length : 0;
    return { words, minutes: readingMinutesFor(fullHtml) };
  }, [fullHtml]);

  const autosave = useAutosave(
    article.id,
    {
      title,
      subtitle,
      excerpt,
      bodyHtml: fullHtml,
      bodyMarkdown: markdownMode ? markdown : "",
      ...(series ? { twoAnswers: isTwoAnswers ? { intro, answers } : null } : {}),
    },
    { enabled: Boolean(article.id) }
  );

  // A completed form save makes the pending autosave redundant.
  const { markSaved } = autosave;
  useEffect(() => {
    if (state.ok && state.message) markSaved();
  }, [state, markSaved]);

  const submitWith = (nextIntent: string) => {
    setIntent(nextIntent);
    // Let React commit the hidden input before the form posts.
    queueMicrotask(() => formRef.current?.requestSubmit());
  };

  /** The "insert image" button in every text box: choose, upload, return a URL. */
  const requestImage = () =>
    new Promise<string | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = async () => {
        const file = input.files?.[0];
        resolve(file ? await upload(file) : null);
      };
      input.click();
    });

  async function pickFeaturedImage(file: File) {
    const url = await upload(file);
    if (url) setImageUrl(url);
  }

  const isLive = article.status === "published";
  const inReview = article.status === "in_review";
  const publicHref = article.categorySlug
    ? `/article/${article.categorySlug}/${slug}`
    : null;

  return (
    <form ref={formRef} action={formAction} className="pb-24">
      <input type="hidden" name="id" value={article.id ?? ""} />
      <input type="hidden" name="intent" value={intent} />
      <input
        type="hidden"
        name="body_html"
        value={markdownMode || isTwoAnswers ? "" : bodyHtml}
      />
      {series && (
        <input type="hidden" name="layout" value={isTwoAnswers ? "two_answers" : "standard"} />
      )}
      {isTwoAnswers && (
        <>
          <input type="hidden" name="intro_html" value={intro} />
          <input type="hidden" name="answer_1_html" value={answers[0].html} />
          <input type="hidden" name="answer_2_html" value={answers[1].html} />
        </>
      )}
      <input type="hidden" name="featured_image_url" value={imageUrl} />

      {/* ---------------------------------------------------------------- */}
      {/* Header                                                            */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/articles"
            className="text-sm font-medium text-muted hover:text-brand"
          >
            ← Articles
          </Link>
          <StatusBadge status={article.status} scheduledFor={article.scheduledFor} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLive && publicHref && (
            <Link
              href={publicHref}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
            >
              <ExternalLink className="h-3.5 w-3.5" /> View
            </Link>
          )}

          <button
            type="button"
            disabled={pending}
            onClick={() => submitWith("save")}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-60"
          >
            {pending && intent === "save" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            Save
          </button>

          {isLive ? (
            <button
              type="button"
              disabled={pending || !canPublish}
              onClick={() => submitWith("draft")}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-60"
            >
              <Eye className="h-3.5 w-3.5" /> Unpublish
            </button>
          ) : null}

          {/*
            The primary action differs by role. A contributor can't publish, so
            offering them a disabled Publish button as their brightest control
            was telling them what they can't do. Theirs is "Send to desk".
          */}
          {canPublish ? (
            <>
              {inReview && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => submitWith("draft")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-60"
                >
                  Return to drafts
                </button>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => submitWith("publish")}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {pending && intent === "publish" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                {isLive ? "Update" : "Publish"}
              </button>
            </>
          ) : inReview ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => submitWith("draft")}
              title="Pull this back out of the review queue."
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-60"
            >
              Withdraw from review
            </button>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => submitWith("submit")}
              title="An editor reviews it and decides whether it runs."
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {pending && intent === "submit" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SendHorizonal className="h-3.5 w-3.5" />
              )}
              Send to desk
            </button>
          )}
        </div>
      </div>

      <AutosaveIndicator status={autosave} hasId={Boolean(article.id)} />

      {state.message && (
        <div
          role="status"
          className={cn(
            "mt-4 flex items-start gap-2 rounded-lg px-4 py-3 text-sm",
            state.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-brand/10 text-brand"
          )}
        >
          {state.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{state.message}</span>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Two-column body                                                   */}
      {/* ---------------------------------------------------------------- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Main column ---------------------------------------------------- */}
        <div className="min-w-0 space-y-5">
          <div>
            <label htmlFor="title" className="sr-only">
              Headline
            </label>
            <input
              id="title"
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline"
              required
              className="w-full border-0 bg-transparent p-0 font-serif text-3xl font-bold leading-tight outline-none placeholder:text-muted/50 sm:text-4xl"
            />
            {state.errors?.title && (
              <p className="mt-1 text-sm text-brand">{state.errors.title}</p>
            )}
          </div>

          <div>
            <label htmlFor="subtitle" className="sr-only">
              Standfirst
            </label>
            <input
              id="subtitle"
              name="subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Standfirst — one line of context under the headline (optional)"
              className="w-full border-0 bg-transparent p-0 text-lg text-muted outline-none placeholder:text-muted/50"
            />
          </div>

          {series && (
            <fieldset disabled={markdownMode}>
              <legend className="text-sm font-semibold">Layout</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["standard", "Standard", "One story, one body."],
                    ["two_answers", "Two answers", "A shared intro, then two authors side by side."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm has-[:checked]:border-brand has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
                  >
                    <input
                      type="radio"
                      name="layout_choice"
                      checked={(value === "two_answers") === isTwoAnswers}
                      onChange={() => changeLayout(value)}
                      className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
                    />
                    <span>
                      <span className="font-semibold">{label}</span>
                      <span className="block text-xs text-muted">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {markdownMode && (
                <p className="mt-1.5 text-xs text-muted">Switch to rich text to change the layout.</p>
              )}
            </fieldset>
          )}

          <div className="flex items-center justify-between border-y border-border py-2 text-xs text-muted">
            <span>
              {stats.words.toLocaleString()} words · {stats.minutes} min read
            </span>
            {!isTwoAnswers && (
              <button
                type="button"
                onClick={() => setMarkdownMode((v) => !v)}
                className="font-semibold hover:text-brand"
              >
                {markdownMode ? "Switch to rich text" : "Write in Markdown"}
              </button>
            )}
          </div>

          {isTwoAnswers ? (
            <div className="space-y-6">
              <section>
                <h2 className="mb-2 text-sm font-semibold">Shared intro</h2>
                <RichTextEditor
                  label="Shared intro"
                  placeholder="Set up the question both writers are answering…"
                  compact
                  value={intro}
                  onChange={setIntro}
                  onImageRequest={requestImage}
                />
              </section>
              {answers.map((answer, i) => {
                const label = i === 0 ? "First answer" : "Second answer";
                return (
                  <section key={label} aria-label={label}>
                    <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
                      <label className="min-w-0 flex-1 basis-56">
                        <span className="text-sm font-semibold">{label}: author</span>
                        <select
                          name={`answer_${i + 1}_author`}
                          value={answer.authorSlug}
                          onChange={(e) => {
                            const next = e.target.value;
                            setAnswer(i, { authorSlug: next });
                            setFeaturing((list) => list.filter((s) => s !== next));
                          }}
                          className={inputClass}
                        >
                          <option value="">— choose —</option>
                          {authors
                            .filter((a) => a.slug !== answers[1 - i].authorSlug)
                            .map((a) => (
                              <option key={a.slug} value={a.slug}>
                                {a.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      {i === 1 && (
                        <button
                          type="button"
                          onClick={() => setAnswers(([a, b]) => [b, a])}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
                        >
                          <ArrowUpDown className="h-3.5 w-3.5" aria-hidden /> Swap order
                        </button>
                      )}
                    </div>
                    <RichTextEditor
                      label={`${label}: text`}
                      placeholder="Write this answer…"
                      compact
                      value={answer.html}
                      onChange={(html) => setAnswer(i, { html })}
                      onImageRequest={requestImage}
                    />
                  </section>
                );
              })}
              <p className="text-xs text-muted">
                The first answer is on the left on desktop and on top on phones. Its author leads
                the byline.
              </p>
              <input type="hidden" name="body_markdown" value="" />
            </div>
          ) : markdownMode ? (
            <div>
              <textarea
                name="body_markdown"
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                rows={24}
                placeholder={"## A subheading\n\nWrite in Markdown. It converts to formatted text on save."}
                className="w-full rounded-xl border border-border bg-surface p-4 font-mono text-sm leading-relaxed outline-none focus:border-brand"
              />
              <p className="mt-2 text-xs text-muted">
                Markdown replaces the rich-text body when you save.
              </p>
            </div>
          ) : (
            <>
              <RichTextEditor
                value={bodyHtml}
                onChange={setBodyHtml}
                onImageRequest={requestImage}
              />
              <input type="hidden" name="body_markdown" value="" />
            </>
          )}
          {state.errors?.body && <p className="text-sm text-brand">{state.errors.body}</p>}
        </div>

        {/* Sidebar --------------------------------------------------------- */}
        <aside className="space-y-4">
          {/* Featured image */}
          <Panel title="Featured image">
            {imageUrl ? (
              <div className="space-y-3">
                <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-surface-muted">
                  {/* Unoptimized: the URL may be an arbitrary host the editor pasted in. */}
                  <NextImage
                    src={imageUrl}
                    alt=""
                    fill
                    sizes="320px"
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center transition-colors hover:border-brand">
                {uploading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-muted" />
                ) : (
                  <ImagePlus className="h-6 w-6 text-muted" />
                )}
                <span className="text-sm font-semibold">
                  {uploading ? "Uploading…" : "Upload an image"}
                </span>
                <span className="text-xs text-muted">JPEG, PNG, WebP or AVIF · up to 10 MB</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void pickFeaturedImage(file);
                  }}
                />
              </label>
            )}

            {uploadError && <p className="mt-2 text-xs text-brand">{uploadError}</p>}

            <Field label="Alt text" hint="Describe the image for screen readers and search.">
              <input
                name="featured_image_alt"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Caption">
              <input
                name="featured_image_caption"
                defaultValue={article.featuredImageCaption}
                className={inputClass}
              />
            </Field>
          </Panel>

          {/* Series */}
          {series && (
            <Panel title="Series">
              <Field
                label="Series"
                hint={
                  seriesOptions.length > 0
                    ? "Optional. An article can be in one series."
                    : "No series yet. An editor can create one under Series."
                }
              >
                <select
                  name="series"
                  value={seriesId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSeriesId(next);
                    setSeriesPart(
                      !next
                        ? ""
                        : next === article.seriesId && article.seriesPart
                          ? String(article.seriesPart)
                          : String(nextPart(next, usedParts, article.id))
                    );
                  }}
                  className={inputClass}
                >
                  <option value="">— none —</option>
                  {seriesOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                      {s.archived ? " (archived)" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              {seriesId && (
                <>
                  <Field
                    label="Part number"
                    hint={
                      partNumber
                        ? `Readers see "${partLabel(partNumber, chosenSeries?.plannedParts)}". Suggested: ${nextPart(seriesId, usedParts, article.id)}.`
                        : `Suggested: ${nextPart(seriesId, usedParts, article.id)}.`
                    }
                  >
                    <input
                      type="number"
                      name="series_part"
                      required
                      min={1}
                      max={999}
                      step={1}
                      value={seriesPart}
                      onChange={(e) => setSeriesPart(e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <div role="status">
                    {partClash && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-brand">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="min-w-0 break-words">
                          Part {partClash.part} is already used by “{partClash.title}”. You can still
                          save.
                        </span>
                      </p>
                    )}
                    {chosenSeries?.plannedParts && partNumber && partNumber > chosenSeries.plannedParts ? (
                      <p className="mt-2 text-xs text-muted">
                        This is past the {chosenSeries.plannedParts} planned parts, so readers won&apos;t
                        see a total here.
                      </p>
                    ) : null}
                  </div>
                  {state.errors?.series_part && (
                    <p className="mt-1 text-xs text-brand">{state.errors.series_part}</p>
                  )}
                </>
              )}
            </Panel>
          )}

          {/* Organise */}
          <Panel title="Organise">
            <Field label="Category">
              <select
                name="category"
                defaultValue={article.categorySlug}
                onChange={(e) => {
                  setCategorySlug(e.target.value);
                  // A subcategory belongs to one category only.
                  setSubcategoryId("");
                }}
                className={inputClass}
              >
                <option value="">— none —</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>

            {subcategories.length > 0 && (
              <>
                {/* A disabled select isn't submitted, so the value travels here:
                    changing the category must clear the old choice on save. */}
                <input type="hidden" name="subcategory" value={subcategoryId} />
                <Field
                  label="Subcategory"
                  hint={categorySlug ? "Optional." : "Pick a category first."}
                >
                  <select
                    value={subcategoryId}
                    disabled={subcategoryOptions.length === 0}
                    onChange={(e) => setSubcategoryId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">— none —</option>
                    {subcategoryOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}

            <input type="hidden" name="guest_mode" value={guestByline ? "on" : "off"} />
            {isTwoAnswers && (
              <p className="mt-3 text-xs text-muted">
                The byline is the two answers&apos; authors, chosen above each answer.
              </p>
            )}
            {!isGuest && !isTwoAnswers && (
              <Field label="Author">
                <select
                  name="author"
                  value={leadSlug}
                  onChange={(e) => {
                    const next = e.target.value;
                    setLeadSlug(next);
                    setCoAuthors((list) => list.filter((s) => s !== next));
                    setFeaturing((list) => list.filter((s) => s !== next));
                  }}
                  className={inputClass}
                >
                  <option value="">— none —</option>
                  {authors.map((a) => (
                    <option key={a.slug} value={a.slug}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {!isTwoAnswers && (
              <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm first:mt-0">
                <input
                  type="checkbox"
                  checked={isGuest}
                  onChange={(e) => setIsGuest(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                By a guest writer
              </label>
            )}
            {guestByline && (
              <div className="mt-3 border-l-2 border-border pl-4">
                <Field label="Guest name" hint="Shown in place of an author. No profile is created.">
                  <input
                    name="guest_name"
                    required
                    maxLength={200}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className={inputClass}
                  />
                  {state.errors?.guest_name && (
                    <span className="mt-1 block text-xs text-brand">{state.errors.guest_name}</span>
                  )}
                </Field>
                <Field label="Guest link (optional)" hint="Their name links here. Starts with http:// or https://.">
                  <input
                    type="url"
                    name="guest_url"
                    pattern="[Hh][Tt][Tt][Pp][Ss]?://.+"
                    title="A full link starting with http:// or https://"
                    value={guestUrl}
                    onChange={(e) => setGuestUrl(e.target.value)}
                    placeholder="https://"
                    className={inputClass}
                  />
                  {state.errors?.guest_url && (
                    <span className="mt-1 block text-xs text-brand">{state.errors.guest_url}</span>
                  )}
                </Field>
                <Field label="Credit line (optional)" hint="Shown in italics under the byline.">
                  <textarea
                    name="guest_credit"
                    rows={3}
                    maxLength={500}
                    value={guestCredit}
                    onChange={(e) => setGuestCredit(e.target.value)}
                    placeholder="This column originally appeared in The Globe and Mail."
                    className={inputClass}
                  />
                </Field>
              </div>
            )}

            {/* Tells the save action these fields were on the form. */}
            <input type="hidden" name="bylines_present" value="1" />

            <Field
              label="Content type"
              hint={
                typeChoice === null
                  ? `Suggested from the section and author. Readers see "${readerLabel(contentType, contentSource || bylineName)}".`
                  : `Readers see "${readerLabel(contentType, contentSource || bylineName)}".`
              }
            >
              <select
                name="content_type"
                value={contentType}
                onChange={(e) => {
                  const next = e.target.value;
                  if (isContentType(next)) setTypeChoice(next);
                }}
                className={inputClass}
              >
                <option value="news">News: reporting</option>
                <option value="opinion">Opinion: columns, editorials, essays</option>
                <option value="press">From an organization: press release or submitted</option>
              </select>
            </Field>
            {contentType === "press" && (
              <Field label="Organization" hint={`Shown as "From …". Leave blank to use the author's name.`}>
                <input
                  name="content_source"
                  value={contentSource}
                  onChange={(e) => setContentSource(e.target.value)}
                  placeholder={bylineName || "Northeastern State University"}
                  className={inputClass}
                />
              </Field>
            )}
            <input type="hidden" name="content_type_present" value="1" />

            {!isGuest && !isTwoAnswers && (
              <AuthorPicker
                name="coauthors"
                label="Co-authors"
                hint="Shared byline. Co-authors can edit this piece from their own account."
                options={authors.filter((a) => a.slug !== leadSlug)}
                selected={coAuthors}
                onChange={(next) => {
                  setCoAuthors(next);
                  setFeaturing((list) => list.filter((s) => !next.includes(s)));
                }}
                disabled={!leadSlug}
                disabledNote="Choose the lead author first."
              />
            )}

            <AuthorPicker
              name="featuring"
              label="Featuring"
              hint="Tag contributors who appear in the piece. Listed under it and on their profiles."
              options={authors.filter((a) => !bylineSlugs.includes(a.slug))}
              selected={featuring}
              onChange={setFeaturing}
            />

            <Field label="Tags" hint="Comma separated.">
              <input
                name="tags"
                defaultValue={article.tags.join(", ")}
                placeholder="city-council, budget"
                className={inputClass}
              />
            </Field>

            <Field label="Desk">
              <select name="region" defaultValue={article.region} className={inputClass}>
                <option value="">— unset —</option>
                <option value="local">Local</option>
                <option value="national">National</option>
                <option value="world">World</option>
              </select>
            </Field>

            <div className="mt-3 space-y-2">
              <Check name="is_trending" label="Favor in Trending (tie-breaker)" defaultChecked={article.isTrending} />
            </div>
          </Panel>

          {/* Publishing */}
          <Panel title="Publishing">
            <Field label="URL slug" hint={`/article/${article.categorySlug || "…"}/${slug || "…"}`}>
              <input
                name="slug"
                value={slug}
                onChange={(e) => setSlugOverride(e.target.value)}
                className={inputClass}
              />
            </Field>

            <Field
              label="Schedule for later (Central time)"
              hint={scheduledForIso ? `Publishes ${formatDateTime(scheduledForIso)} Central.` : undefined}
            >
              <input
                type="datetime-local"
                name="scheduled_for"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className={inputClass}
              />
            </Field>
            {/*
              `datetime-local` submits no timezone, so the server would read it
              as UTC and publish hours early. Send the absolute instant, read as
              Central time, and let the server prefer it.
            */}
            <input type="hidden" name="scheduled_for_iso" value={scheduledForIso} />
            {state.errors?.scheduled_for && (
              <p className="text-xs text-brand">{state.errors.scheduled_for}</p>
            )}

            <Field
              label="Updated (Central time)"
              hint={
                displayUpdatedIso
                  ? `Readers see "Updated ${formatDateTime(displayUpdatedIso)}" under the byline.`
                  : "Optional. Set it when a published story changes in a way readers should know about."
              }
            >
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  aria-label="Updated time shown to readers"
                  value={displayUpdated}
                  onChange={(e) => setDisplayUpdated(e.target.value)}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setDisplayUpdated(toSiteInputValue(Date.now()))}
                  className="shrink-0 rounded-full border border-border px-3 text-xs font-semibold hover:border-brand"
                >
                  Now
                </button>
                {displayUpdated && (
                  <button
                    type="button"
                    onClick={() => setDisplayUpdated("")}
                    className="shrink-0 rounded-full px-2 text-xs font-semibold text-muted hover:text-brand"
                  >
                    Clear
                  </button>
                )}
              </div>
            </Field>
            {/* Always sent, so clearing the field removes the line. */}
            <input type="hidden" name="display_updated_present" value="1" />
            <input type="hidden" name="display_updated_at_iso" value={displayUpdatedIso} />

            <Field
              label="Correction"
              hint={
                correction.trim()
                  ? correction.trim() === article.correctionNote.trim() && article.correctionAt
                    ? `Shown at the end of the story, dated ${formatDateTime(article.correctionAt)}. Changing the text re-dates it.`
                    : "Shown at the end of the story, dated when you save."
                  : "For a factual error in a published story: say what was wrong and what is right. Spelling and style fixes don't need one."
              }
            >
              <textarea
                name="correction_note"
                aria-label="Correction shown to readers"
                rows={3}
                maxLength={1000}
                value={correction}
                onChange={(e) => setCorrection(e.target.value)}
                placeholder="An earlier version of this story gave the wrong date for the meeting. It is Dec. 15."
                className={inputClass}
              />
            </Field>
            {/* Always sent, so clearing the field removes the note. */}
            <input type="hidden" name="correction_present" value="1" />
            <input type="hidden" name="correction_original" value={article.correctionNote} />

            <button
              type="button"
              disabled={pending || !canPublish || !scheduledFor}
              onClick={() => submitWith("schedule")}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:border-brand disabled:opacity-50"
            >
              <Clock className="h-3.5 w-3.5" /> Schedule
            </button>

            {article.id && (
              <button
                type="button"
                disabled={pending}
                onClick={() => submitWith("archive")}
                className="mt-2 w-full rounded-full px-4 py-2 text-xs font-semibold text-muted hover:text-brand"
              >
                Archive this article
              </button>
            )}
          </Panel>

          {/* Preview link */}
          {article.id && article.previewToken && (
            <Panel title="Preview link">
              <p className="text-xs leading-relaxed text-muted">
                Opens the article exactly as it will look, before it is live.
                Anyone with the link can read it — no sign-in — so treat it like
                a private link, not a secret.
              </p>
              <div className="mt-3">
                <CopyLink path={`/preview/${article.previewToken}`} />
              </div>
            </Panel>
          )}

          {/* Review */}
          {!canPublish && !isLive && (
            <Panel title="Review">
              <Field
                label="Note to the desk"
                hint="Optional. Sent with the piece when you press “Send to desk”."
              >
                <textarea
                  name="review_note"
                  rows={3}
                  placeholder="Anything the editor should know — a source to check, a headline you're unsure about."
                  className={inputClass}
                />
              </Field>
            </Panel>
          )}

          {/* Newsletter */}
          <Panel title="Newsletter">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                name="notify_subscribers"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
                disabled={Boolean(article.notifiedAt)}
                className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
              />
              <span className="text-sm">
                <span className="font-semibold">Notify subscribers</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  {article.notifiedAt
                    ? `Announcement already sent ${formatDateTime(article.notifiedAt)}.`
                    : "Emails readers when this publishes. Leave unchecked to publish silently."}
                </span>
              </span>
            </label>

            {!article.notifiedAt && (
              // Never `disabled`: "Send announcement now" needs the choice
              // submitted even when the checkbox is off.
              <fieldset
                className={`mt-3 space-y-2 border-l-2 border-border pl-4 ${notify ? "" : "opacity-60"}`}
              >
                <legend className="sr-only">Who gets the announcement</legend>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="notify_audience"
                    value="author"
                    checked={audience === "author"}
                    onChange={() => setAudience("author")}
                    className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
                  />
                  <span>
                    <span className="font-semibold">
                      {bylineSlugs.length > 1 ? "The byline\u2019s subscribers" : "The author\u2019s subscribers"}
                    </span>
                    <span className="block text-xs text-muted">
                      {guestByline
                        ? "Guest writers have no subscribers. Choose All subscribers to send one."
                        : followerCount > 0
                          ? `${bylineSlugs.length > 1 ? "Up to " : ""}${followerCount.toLocaleString()} reader${followerCount === 1 ? "" : "s"} who follow ${bylineSlugs.length > 1 ? "someone on the byline" : "this author"}.`
                          : `${bylineSlugs.length > 1 ? "No one on the byline has" : "This author has no"} subscribers yet.`}
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="notify_audience"
                    value="all"
                    checked={audience === "all"}
                    onChange={() => setAudience("all")}
                    className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
                  />
                  <span>
                    <span className="font-semibold">All subscribers</span>
                    <span className="block text-xs text-muted">
                      {subscriberCount > 0
                        ? `Everyone on the list — ${subscriberCount.toLocaleString()} confirmed subscriber${subscriberCount === 1 ? "" : "s"}.`
                        : "No confirmed subscribers yet."}
                    </span>
                  </span>
                </label>
              </fieldset>
            )}

            {!emailReady && (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Resend isn&apos;t configured, so no email will be sent.
              </p>
            )}

            {isLive && !article.notifiedAt && canPublish && (
              <button
                type="submit"
                formAction={sendAnnouncementForm}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:border-brand"
              >
                <Send className="h-3.5 w-3.5" /> Send announcement now
              </button>
            )}
          </Panel>

          {/* SEO */}
          <Panel title="Search & social">
            <Field
              label="Summary"
              hint="Shown on cards and in the newsletter. Auto-written if left blank."
            >
              <textarea
                name="excerpt"
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder={autoExcerpt(fullHtml, 120) || "A one-sentence summary."}
                className={inputClass}
              />
            </Field>

            <Field label="SEO title" hint={`${(seoTitle || title).length}/60 characters`}>
              <input
                name="seo_title"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder={title}
                className={inputClass}
              />
            </Field>

            <Field
              label="Meta description"
              hint={`${(metaDescription || excerpt).length}/160 characters`}
            >
              <textarea
                name="meta_description"
                rows={3}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder={excerpt}
                className={inputClass}
              />
            </Field>
          </Panel>

          {article.updatedAt && (
            <p className="px-1 text-xs text-muted">
              Last saved {formatDateTime(article.updatedAt)}
            </p>
          )}
        </aside>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

const inputClass =
  "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand";

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="mt-3 block first:mt-0">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block break-words text-xs text-muted">{hint}</span>}
    </label>
  );
}

/**
 * Checkbox list of contributors. Order of selection is byline order, so the
 * first co-author ticked is listed second on the article.
 */
function AuthorPicker({
  name,
  label,
  hint,
  options,
  selected,
  onChange,
  disabled = false,
  disabledNote,
}: {
  name: string;
  label: string;
  hint: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  disabledNote?: string;
}) {
  return (
    <fieldset className="mt-3" disabled={disabled}>
      <legend className="text-sm font-semibold">{label}</legend>
      {selected.map((slug) => (
        <input key={slug} type="hidden" name={name} value={slug} />
      ))}
      {disabled && disabledNote ? (
        <p className="mt-1.5 text-xs text-muted">{disabledNote}</p>
      ) : options.length === 0 ? (
        <p className="mt-1.5 text-xs text-muted">No other contributors to choose.</p>
      ) : (
        <div className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2.5">
          {options.map((a) => {
            const position = selected.indexOf(a.slug);
            return (
              <label key={a.slug} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={position !== -1}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...selected, a.slug]
                        : selected.filter((s) => s !== a.slug)
                    )
                  }
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                <span className="flex-1">{a.name}</span>
                {position !== -1 && selected.length > 1 && (
                  <span className="text-xs text-muted">#{position + 1}</span>
                )}
              </label>
            );
          })}
        </div>
      )}
      <span className="mt-1 block text-xs text-muted">{hint}</span>
    </fieldset>
  );
}

function Check({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="h-4 w-4 accent-[var(--brand)]"
      />
      {label}
    </label>
  );
}

/**
 * Autosave is only trustworthy if it says what it did. Two different things
 * happen behind one word, and conflating them would be a lie an editor could
 * act on: a draft is written back to the article, a live story is only
 * snapshotted into the history.
 */
function AutosaveIndicator({
  status,
  hasId,
}: {
  status: ReturnType<typeof useAutosave>;
  hasId: boolean;
}) {
  if (!hasId) return null;

  const text =
    status.state === "saving"
      ? "Autosaving…"
      : status.state === "error"
        ? status.message ?? "Autosave failed."
        : status.state === "saved" && status.at
          ? `${status.savedToArticle ? "Autosaved" : "Version captured"} at ${formatTime(status.at)}${status.savedToArticle ? "" : " — published text is unchanged until you press Update"}`
          : null;

  if (!text) return null;

  return (
    <p
      aria-live="polite"
      className={cn(
        "mt-3 text-xs",
        status.state === "error" ? "text-brand" : "text-muted"
      )}
    >
      {text}
    </p>
  );
}
