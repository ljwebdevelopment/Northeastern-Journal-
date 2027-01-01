import { NextResponse, type NextRequest } from "next/server";
import { adsEnabled } from "@/lib/ads/config";
import { purgeUnfinishedOrders } from "@/lib/ads/orders";
import { hasServiceRole } from "@/lib/supabase/env";

/** Daily: deletes ad orders (details and images) that were never paid for. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!adsEnabled || !hasServiceRole) return NextResponse.json({ ok: true, deleted: 0 });
  try {
    return NextResponse.json({ ok: true, deleted: await purgeUnfinishedOrders() });
  } catch (error) {
    console.error("[ads] clean-up failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
