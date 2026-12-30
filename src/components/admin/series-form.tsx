"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import NextImage from "next/image";
import Link from "next/link";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { saveSeries } from "@/app/admin/series/actions";
import { initialSeriesFormState } from "@/app/admin/series/state";
import { seriesHref } from "@/lib/content/series";
import { slugify } from "@/lib/richtext";
import type { SeriesRow } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import { useImageUpload } from "./use-image-upload";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-brand";

export function SeriesForm({ series, isLive = false }: { series?: SeriesRow; isLive?: boolean }) {
  const [state, formAction, pending] = useActionState(saveSeries, initialSeriesFormState);
  const formRef = useRef<HTMLFormElement>(null);

  // React resets a form after its action; keep what the editor typed. Native
  // listener for the same reason as the article editor.
  useEffect(() => {
    const form = formRef.current;
    const keepEdits = (e: Event) => e.preventDefault();
    form?.addEventListener("reset", keepEdits);
    return () => form?.removeEventListener("reset", keepEdits);
  }, []);

  const [title, setTitle] = useState(series?.title ?? "");
  // Follows the title until edited by hand; an existing series starts pinned.
  const [slugOverride, setSlugOverride] = useState<string | null>(series?.slug ?? null);
  const slug = slugOverride ?? slugify(title);
  const savedSlug = state.slug ?? series?.slug;
  const [cover, setCover] = useState(series?.cover_image_url ?? "");
  const { upload, uploading, error: uploadError } = useImageUpload();

  return (
    <form ref={formRef} action={formAction} className="rounded-xl border border-border bg-surface p-5">
      <input type="hidden" name="id" value={series?.id ?? ""} />
      <input type="hidden" name="cover_image_url" value={cover} />

      <div className="space-y-5">
        <Field label="Title" error={state.errors.title}>
          {(props) => (
            <input
              {...props}
              name="title"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          )}
        </Field>

        <Field
          label="URL slug"
          error={state.errors.slug}
          hint={
            isLive && savedSlug && slugify(slug) !== savedSlug
              ? `This series is live. Links already shared to ${seriesHref(savedSlug)} will stop working.`
              : seriesHref(slugify(slug) || "…")
          }
        >
          {(props) => (
            <input
              {...props}
              name="slug"
              value={slug}
              onChange={(e) => setSlugOverride(e.target.value)}
              className={inputClass}
            />
          )}
        </Field>

        <Field label="Short description" hint="Shown on the Series pages and in link previews.">
          {(props) => (
            <textarea
              {...props}
              name="description"
              rows={3}
              maxLength={500}
              defaultValue={series?.description ?? ""}
              className={inputClass}
            />
          )}
        </Field>

        <div>
          <p className="text-sm font-semibold">Cover image</p>
          {cover ? (
            <div className="mt-1.5 max-w-sm space-y-2">
              <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-surface-muted">
                <NextImage src={cover} alt="" fill sizes="384px" className="object-cover" unoptimized />
              </div>
              <button
                type="button"
                onClick={() => setCover("")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove cover
              </button>
            </div>
          ) : (
            <label className="mt-1.5 flex max-w-sm cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center transition-colors focus-within:border-brand hover:border-brand">
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-muted" aria-hidden />
              ) : (
                <ImagePlus className="h-6 w-6 text-muted" aria-hidden />
              )}
              <span className="text-sm font-semibold">
                {uploading ? "Uploading…" : "Upload a cover"}
              </span>
              <span className="text-xs text-muted">
                JPEG, PNG, WebP or AVIF · up to 10 MB. Without one, the first part&apos;s photo is used.
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  const url = file && (await upload(file));
                  if (url) setCover(url);
                }}
              />
            </label>
          )}
          {(uploadError || state.errors.cover_image_url) && (
            <p role="alert" className="mt-1.5 text-xs text-brand">
              {uploadError || state.errors.cover_image_url}
            </p>
          )}
        </div>

        <Field label="Cover alt text" hint="Describe the image for screen readers and search.">
          {(props) => (
            <input
              {...props}
              name="cover_image_alt"
              maxLength={500}
              defaultValue={series?.cover_image_alt ?? ""}
              className={inputClass}
            />
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Planned number of parts (optional)"
            error={state.errors.planned_parts}
            hint="If set, readers see “Part 1 of 8”."
          >
            {(props) => (
              <input
                {...props}
                name="planned_parts"
                type="number"
                min={1}
                max={999}
                step={1}
                defaultValue={series?.planned_parts ?? ""}
                className={inputClass}
              />
            )}
          </Field>
          <Field label="Status" error={state.errors.status}>
            {(props) => (
              <select
                {...props}
                name="status"
                defaultValue={series?.status ?? "ongoing"}
                className={inputClass}
              >
                <option value="ongoing">Ongoing</option>
                <option value="complete">Complete</option>
              </select>
            )}
          </Field>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border pt-5">
        <button
          type="submit"
          disabled={pending || uploading}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground hover:opacity-90 disabled:opacity-50"
        >
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          {series ? "Save series" : "Create series"}
        </button>
        {isLive && savedSlug && (
          <Link href={seriesHref(savedSlug)} target="_blank" className="text-sm font-semibold text-accent hover:underline">
            View on the site
          </Link>
        )}
        <p role="status" className={cn("text-sm", state.ok ? "text-muted" : "text-brand")}>
          {state.message}
        </p>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => React.ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={cn("mt-1 break-words text-xs", error ? "text-brand" : "text-muted")}>
          {note}
        </p>
      )}
    </div>
  );
}
