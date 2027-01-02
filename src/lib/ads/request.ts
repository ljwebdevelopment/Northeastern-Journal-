import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { isAdsCheckoutOpen } from "./config";

export const fail = (message: string, status: number, errors?: Record<string, string>) =>
  NextResponse.json({ ok: false, message, errors }, { status });

export const clientIp = (request: NextRequest) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

/** The refusal every public ad route gives while checkout is closed, or null when it's open. */
export const closedResponse = () =>
  isAdsCheckoutOpen() ? null : fail("Online payment isn't open yet. Please email us to reserve a spot.", 503);

/** False once this visitor has made too many attempts. */
export async function underLimit(key: string, max: number, seconds: number): Promise<boolean> {
  const { data } = await createAdminSupabase().rpc("check_rate_limit", {
    limit_key: key,
    max_hits: max,
    window_seconds: seconds,
  });
  return data !== false;
}
