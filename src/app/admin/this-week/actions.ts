"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabase, CONTENT_CACHE_TAG } from "@/lib/supabase/server";
import { getSessionUser, isStaff } from "@/lib/auth/roles";
import { parseWeekItemInput } from "@/lib/content/week-items";

/**
 * Add, edit, hide and delete "This Week" items. Signed-in editors and
 * admins only; RLS enforces the same rule in the database.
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
  if (!user || !isStaff(user.profile.role)) back("Only signed-in editors can change these items.");
  const supabase = await createServerSupabase();
  if (!supabase) back("Supabase is not configured.");
  return { user: user!, supabase: supabase! };
}

export async function saveWeekItem(formData: FormData) {
  const { user, supabase } = await staffClient();
  const input = parseWeekItemInput({
    date: String(formData.get("date") ?? ""),
    time: String(formData.get("time") ?? ""),
    text: String(formData.get("text") ?? ""),
    location: String(formData.get("location") ?? ""),
    url: String(formData.get("url") ?? ""),
  });
  if (!input.ok) back(input.error);
  const { date, time, text, location, url } = input as Extract<typeof input, { ok: true }>;
  const fields = { item_date: date, item_time: time, text, location, url };

  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("week_items").update(fields).eq("id", id)
    : await supabase.from("week_items").insert({ ...fields, created_by: user.id });
  if (error) back("Could not save. Please try again.");

  done(id ? "saved=1" : "added=1");
}

export async function setWeekItemHidden(formData: FormData) {
  const { supabase } = await staffClient();
  const hidden = formData.get("hidden") === "true";
  const { error } = await supabase
    .from("week_items")
    .update({ is_hidden: hidden })
    .eq("id", String(formData.get("id") ?? ""));
  if (error) back("Could not update. Please try again.");
  done(hidden ? "hidden=1" : "shown=1");
}

export async function deleteWeekItem(formData: FormData) {
  const { supabase } = await staffClient();
  const { error } = await supabase.from("week_items").delete().eq("id", String(formData.get("id") ?? ""));
  if (error) back("Could not delete. Please try again.");
  done("deleted=1");
}
