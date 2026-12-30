"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase, CONTENT_CACHE_TAG } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { getSessionUser, isStaff } from "@/lib/auth/roles";
import { slugify } from "@/lib/richtext";
import { parsePart } from "@/lib/content/series";
import type { SeriesFormState } from "./state";

/**
 * Create, edit, archive and restore a series. Editors and admins only: checked
 * here and again by Postgres (the "series staff" policies, migration 0034).
 * There is deliberately no delete, because articles point at the series.
 */

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

const fail = (message: string, errors: Record<string, string> = {}): SeriesFormState => ({
  ok: false,
  message,
  errors,
});

function refresh() {
  updateTag(CONTENT_CACHE_TAG);
  // The footer link and article labels can change on any page.
  revalidatePath("/", "layout");
}

export async function saveSeries(
  _prev: SeriesFormState,
  formData: FormData
): Promise<SeriesFormState> {
  const user = await getSessionUser();
  if (!user || !isStaff(user.profile.role)) {
    return fail("Only editors and administrators can manage series.");
  }
  const supabase = await createServerSupabase();
  if (!supabase) return fail("Supabase isn't configured.");

  const id = text(formData, "id");
  const title = text(formData, "title");
  const slug = slugify(text(formData, "slug") || title);
  const planned = text(formData, "planned_parts");
  const plannedParts = planned ? parsePart(planned) : null;
  const status = text(formData, "status");
  const cover = text(formData, "cover_image_url") || null;

  const errors: Record<string, string> = {};
  if (!title) errors.title = "Give the series a title.";
  else if (!slug) errors.slug = "Enter a URL slug: letters, numbers and dashes.";
  if (planned && plannedParts === null) {
    errors.planned_parts = "Use a whole number from 1 to 999, or leave it blank.";
  }
  if (status !== "ongoing" && status !== "complete") errors.status = "Pick a status.";

  if (cover) {
    // Only a file the dashboard uploaded: an image on another site would
    // stop the public page from loading.
    const uploads = `${SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/`;
    if (!cover.startsWith(uploads)) errors.cover_image_url = "Use the Upload button to add a cover.";
  }

  if (slug && !errors.slug) {
    const { data: clash } = await supabase.from("series").select("id").eq("slug", slug).maybeSingle();
    if (clash && clash.id !== id) errors.slug = "Another series already uses this URL slug.";
  }
  if (Object.keys(errors).length > 0) return fail("Please fix the highlighted fields.", errors);

  const row = {
    title,
    slug,
    description: text(formData, "description"),
    cover_image_url: cover,
    cover_image_alt: text(formData, "cover_image_alt"),
    planned_parts: plannedParts,
    status: status as "ongoing" | "complete",
  };

  const { data, error } = id
    ? await supabase.from("series").update(row).eq("id", id).select("id, slug").maybeSingle()
    : await supabase
        .from("series")
        .insert({ ...row, created_by: user.id })
        .select("id, slug")
        .maybeSingle();

  if (error?.code === "23505") {
    return fail("Please fix the highlighted fields.", {
      slug: "Another series already uses this URL slug.",
    });
  }
  if (error) {
    console.error("[series] save failed:", error.message);
    return fail("We couldn't save this series.");
  }
  // No row back: RLS refused the write.
  if (!data) return fail("You don't have permission to edit series.");

  refresh();
  if (!id) redirect(`/admin/series/${data.id}?created=1`);
  return { ok: true, message: "Series saved.", errors: {}, slug: data.slug };
}

/** Archive or restore, from the list or the edit page. */
export async function setSeriesArchivedForm(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isStaff(user.profile.role)) return;
  const supabase = await createServerSupabase();
  if (!supabase) return;

  const archive = text(formData, "archive") === "true";
  const { data, error } = await supabase
    .from("series")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", text(formData, "id"))
    .select("title")
    .maybeSingle();

  refresh();
  redirect(
    `/admin/series?notice=${encodeURIComponent(
      error || !data
        ? "That series couldn't be changed."
        : `${archive ? "Archived" : "Restored"} “${data.title}”.`
    )}`
  );
}
