import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { financeWebhookSecret, handleEvent, missingFinanceSetup } from "@/lib/finances/stripe-ledger";
import { getStripe } from "@/lib/stripe";

/**
 * Stripe → the Finances ledger. Its own endpoint and signing secret, so the
 * print subscription and ad webhooks are untouched. It only keeps records: it
 * never charges, refunds or emails anyone.
 *
 * Events to enable on this endpoint in Stripe (docs/FINANCES.md):
 *   charge.succeeded, charge.updated
 *   refund.created, refund.updated, refund.failed
 *   charge.dispute.created, .funds_withdrawn, .funds_reinstated, .closed
 *   payout.created, payout.paid, payout.failed, payout.canceled
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (missingFinanceSetup().length > 0) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The raw body, exactly as sent: the signature covers these bytes.
    event = getStripe().webhooks.constructEvent(await request.text(), signature, financeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    return NextResponse.json({ received: true, result: await handleEvent(event) });
  } catch (error) {
    console.error(`[finances] ${event.type} failed:`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Handler failed; Stripe will retry." }, { status: 500 });
  }
}
