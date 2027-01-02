import type { NextRequest } from "next/server";
import { adsEnabled } from "@/lib/ads/config";
import { AD_BUCKET } from "@/lib/ads/orders";
import { createAdminSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";

/**
 * The image of an ad that is running on the site. Uploads live in private
 * storage; this hands one out only while the ad is approved and paid up.
 */
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const missing = () => new Response("Not found", { status: 404 });

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!adsEnabled || !hasServiceRole || !UUID.test(id)) return missing();

  const db = createAdminSupabase();
  const { data: live } = await db.from("site_ads_public").select("id").eq("id", id).maybeSingle();
  if (!live) return missing();
  const { data: order } = await db.from("ad_orders").select("site_image_path").eq("id", id).maybeSingle();
  if (!order?.site_image_path) return missing();
  const { data: file } = await db.storage.from(AD_BUCKET).download(order.site_image_path);
  if (!file) return missing();

  return new Response(file, {
    headers: {
      "Content-Type": order.site_image_path.endsWith(".png") ? "image/png" : "image/jpeg",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
