"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeWebsite } from "@/lib/ads/details";
import { SITE_ADS_CACHE_TAG } from "@/lib/ads/site-ads";
import { getSessionUser, isStaff } from "@/lib/auth/roles";
import { CONTENT_CACHE_TAG, createServerSupabase } from "@/lib/supabase/server";

/** Reviewing ads and setting section sponsors. Editors and admins only; RLS enforces the same. */

const PAGE = "/admin/advertising";
const back = (error: string): never => redirect(`${PAGE}?error=${encodeURIComponent(error)}`);

async function staffClient() {
  const user = await getSessionUser();
  if (!user || !isStaff(user.profile.role)) back("Only signed-in editors can do that.");
  const supabase = await createServerSupabase();
  if (!supabase) back("Supabase is not configured.");
  return { user: user!, supabase: supabase! };
}

export async function reviewAd(formData: FormData) {
  const { user, supabase } = await staffClient();
  const decision = formData.get("decision");
  if (decision !== "approved" && decision !== "rejected" && decision !== "pending_review") {
    back("Choose approve or reject.");
  }
  const { data, error } = await supabase
    .from("ad_orders")
    .update({
      review_status: decision as "approved" | "rejected" | "pending_review",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", String(formData.get("id") ?? ""))
    .eq("payment_status", "paid")
    .select("id");
  if (error || !data?.length) back("Could not save that decision. Please try again.");

  updateTag(SITE_ADS_CACHE_TAG);
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=${decision}`);
}

export async function saveSponsor(formData: FormData) {
  const { supabase } = await staffClient();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const rawUrl = String(formData.get("url") ?? "").trim();
  const url = normalizeWebsite(rawUrl);
  const enabled = formData.get("enabled") === "on";
  if (rawUrl && !url) back("That sponsor link isn't a working web address.");
  if (enabled && (!name || !url)) back("A sponsor needs a name and a link before it can be shown.");

  const { data, error } = await supabase
    .from("categories")
    .update({ sponsor_enabled: enabled, sponsor_name: name || null, sponsor_url: url })
    .eq("id", String(formData.get("id") ?? ""))
    .select("id");
  if (error || !data?.length) back("Could not save the sponsor. Has migration 0035 been run?");

  updateTag(CONTENT_CACHE_TAG);
  revalidatePath("/category", "layout");
  redirect(`${PAGE}?saved=sponsor`);
}
