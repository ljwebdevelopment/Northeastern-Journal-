"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase, CONTENT_CACHE_TAG } from "@/lib/supabase/server";
import { getSessionUser, isStaff } from "@/lib/auth/roles";
import { parseWeekItemInput } from "@/lib/content/week-items";

/**
 * Add, edit and delete "This Week" items. Editors and admins only; RLS
 * enforces the same rule in the database.
 */

const PAGE = "/admin/this-week";

function done(query: string): never {
  updateTag(CONTENT_CACHE_TAG);
  revalidatePath("/");
  revalidatePath(PAGE);
  redirect(`${PAGE}?${query}`);
}

const back = (error: string): never => redirect(`${PAGE}?error=${encodeURIComponent(error)}`);

async function staffClient() {
  const user = await getSessionUser();
  if (!user || !isStaff(user.profile.role)) back("Only editors can change these items.");
  const supabase = await createServerSupabase();
  if (!supabase) back("Supabase is not configured.");
  return { user: user!, supabase: supabase! };
}

export async function saveWeekItem(formData: FormData) {
  const { user, supabase } = await staffClient();
  const input = parseWeekItemInput({
    date: String(formData.get("date") ?? ""),
    text: String(formData.get("text") ?? ""),
    url: String(formData.get("url") ?? ""),
  });
  if (!input.ok) back(input.error);
  const { date, text, url } = input as Extract<typeof input, { ok: true }>;

  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("week_items").update({ item_date: date, text, url }).eq("id", id)
    : await supabase.from("week_items").insert({ item_date: date, text, url, created_by: user.id });
  if (error) back("Could not save. Please try again.");

  done(id ? "saved=1" : "added=1");
}

export async function deleteWeekItem(formData: FormData) {
  const { supabase } = await staffClient();
  const { error } = await supabase.from("week_items").delete().eq("id", String(formData.get("id") ?? ""));
  if (error) back("Could not delete. Please try again.");
  done("deleted=1");
}
