import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { canHandleDonations, donationsWebhookSecret } from "@/lib/donations/config";
import { handleDonationEvent } from "@/lib/donations/records";
import { getStripe } from "@/lib/stripe";

/**
 * Stripe → site notifications for donations. Its own endpoint and signing
 * secret, separate from the print, advertising and finance webhooks. It keeps
 * working while new donations are switched off, so monthly donors still get
 * receipts.
 *
 * Events to enable on this endpoint in Stripe (docs/DONATIONS.md):
 *   checkout.session.completed, checkout.session.expired
 *   invoice.paid, invoice.payment_failed
 *   customer.subscription.updated, customer.subscription.deleted
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!canHandleDonations) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The raw body, exactly as sent: the signature covers these bytes.
    event = getStripe().webhooks.constructEvent(await request.text(), signature, donationsWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    await handleDonationEvent(event);
  } catch (error) {
    console.error(`[donate] ${event.type} failed:`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Handler failed; Stripe will retry." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
