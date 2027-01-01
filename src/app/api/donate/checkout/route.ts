import { NextResponse, type NextRequest } from "next/server";
import { isDonationsOpen } from "@/lib/donations/config";
import { checkDonation } from "@/lib/donations/donation";
import { startDonation } from "@/lib/donations/records";
import { isLiveKey } from "@/lib/finances/stripe-ledger";
import { verifyCaptcha } from "@/lib/security/captcha";
import { createAdminSupabase } from "@/lib/supabase/server";

/**
 * Starts a donation: checks it, then returns Stripe's payment page. Refuses
 * while donations are closed, before reading anything that was sent.
 *
 * Small donation forms attract people testing stolen cards, so unlike the
 * site's other forms this one refuses when a check can't be completed.
 */
export const runtime = "nodejs";

const fail = (message: string, status: number, errors?: Record<string, string>) =>
  NextResponse.json({ ok: false, message, errors }, { status });

export async function POST(request: NextRequest) {
  if (!isDonationsOpen()) return fail("Online donations aren't open yet.", 503);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object") throw new Error();
  } catch {
    return fail("Invalid request.", 400);
  }

  const checked = checkDonation(body);
  if (!checked.ok) return fail("Please check the highlighted fields.", 400, checked.errors);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const db = createAdminSupabase();
  const limits: [key: string, max: number, seconds: number][] = [
    [`donate:ip:${ip}`, 5, 600],
    [`donate:ip-day:${ip}`, 20, 86400],
    [`donate:email:${checked.donation.email}`, 6, 3600],
    // Everyone together: a brake on an attack spread over many addresses.
    ["donate:all", 120, 3600],
  ];
  for (const [limit_key, max_hits, window_seconds] of limits) {
    const { data: allowed } = await db.rpc("check_rate_limit", { limit_key, max_hits, window_seconds });
    if (allowed !== true) return fail("Too many attempts just now. Please wait a while and try again.", 429);
  }

  const captcha = await verifyCaptcha(typeof body.captchaToken === "string" ? body.captchaToken : null, ip, { strict: true });
  if (!captcha.ok) return fail(captcha.message ?? "Please complete the verification.", 400);

  try {
    const url = await startDonation(
      checked.donation,
      { ip, userAgent: request.headers.get("user-agent") },
      { livemode: isLiveKey }
    );
    return NextResponse.json({ ok: true, url });
  } catch (error) {
    console.error("[donate] checkout failed:", error instanceof Error ? error.message : error);
    return fail("Something went wrong and you haven't been charged. Please try again, or email us.", 500);
  }
}
