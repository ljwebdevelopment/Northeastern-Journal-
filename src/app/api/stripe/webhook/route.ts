import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripe, isStripeConfigured, webhookSecret } from "@/lib/stripe";
import { hasServiceRole } from "@/lib/supabase/env";
import { recordCheckout, syncCustomer, syncSubscription } from "@/lib/print/subscribers";

/**
 * Stripe → site notifications for the print subscription.
 *
 * Stripe calls this after a payment and whenever a subscription changes. The
 * signature check proves the call really came from Stripe; anything that
 * fails it is refused. A 500 makes Stripe retry later, which is safe: every
 * handler can run twice without doubling anything.
 *
 * Events to enable on the endpoint in Stripe (docs/STRIPE_SETUP.md):
 *   checkout.session.completed
 *   customer.subscription.updated
 *   customer.subscription.deleted
 *   customer.updated
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isStripeConfigured || !webhookSecret || !hasServiceRole) {
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The raw body, exactly as sent: the signature covers these bytes.
    event = getStripe().webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await recordCheckout(event.data.object);
        break;
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
        break;
      case "customer.updated":
        await syncCustomer(event.data.object);
        break;
      default:
        // Not ours to handle; acknowledge so Stripe doesn't retry.
        break;
    }
  } catch (error) {
    console.error(
      `[stripe] ${event.type} failed:`,
      error instanceof Error ? error.message : error
    );
    return NextResponse.json({ error: "Handler failed; Stripe will retry." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
