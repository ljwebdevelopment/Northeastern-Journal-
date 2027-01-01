import "server-only";

import { createPublicSupabase } from "@/lib/supabase/server";
import { adsEnabled } from "./config";
import { pickForPage } from "./rotation";

/** Cleared when an editor approves or rejects an ad, or one is canceled. */
export const SITE_ADS_CACHE_TAG = "nj-site-ads";

export interface SiteAd {
  id: string;
  businessName: string;
  url: string;
}

/**
 * The advertiser's ad to show on a page, or null for none. Only approved,
 * paid-up ads exist here (the `site_ads_public` view), and none while
 * advertising is switched off.
 */
export async function getSiteAd(pageKey: string): Promise<SiteAd | null> {
  if (!adsEnabled) return null;
  const supabase = createPublicSupabase(300, [SITE_ADS_CACHE_TAG]);
  if (!supabase) return null;
  const { data, error } = await supabase.from("site_ads_public").select("id, business_name, website_url").order("id");
  if (error || !data) return null;
  const ad = pickForPage(data, pageKey);
  return ad && { id: ad.id, businessName: ad.business_name, url: ad.website_url };
}
