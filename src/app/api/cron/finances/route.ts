import { NextResponse, type NextRequest } from "next/server";
import { canReadStripe, importFromStripe } from "@/lib/finances/stripe-ledger";
import { createAdminSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";

/** Nightly: adds repeating expenses that fell due and anything from Stripe we don't have yet, and deletes old unpaid donations. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Long enough to cover a webhook outage; what's already recorded is skipped. */
const LOOK_BACK_DAYS = 35;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!hasServiceRole) return NextResponse.json({ ok: true, skipped: "No service-role key." });
  try {
    const { data: recurring, error } = await createAdminSupabase().rpc("post_recurring_expenses");
    if (error) throw new Error(`Repeating expenses: ${error.message}`);
    const since = new Date(Date.now() - LOOK_BACK_DAYS * 24 * 60 * 60 * 1000);
    const stripe = canReadStripe ? await importFromStripe(since) : null;
    // Last, and only logged if it fails, so it can never hold up the records above.
    const { error: forgetError } = await createAdminSupabase().rpc("forget_unpaid_donations");
    if (forgetError) console.error("[finances] clearing unpaid donations:", forgetError.message);
    return NextResponse.json({ ok: true, recurring, stripe });
  } catch (error) {
    console.error("[finances] nightly job failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
