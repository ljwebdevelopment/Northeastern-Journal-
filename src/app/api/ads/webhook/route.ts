import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { adsEnabled, adsWebhookSecret } from "@/lib/ads/config";
import { dropExpiredCheckout, markPaymentFailed, recordAdCheckout, syncAdSubscription } from "@/lib/ads/orders";
import { SITE_ADS_CACHE_TAG } from "@/lib/ads/site-ads";
import { getStripe } from "@/lib/stripe";
import { hasServiceRole } from "@/lib/supabase/env";

/**
 * Stripe → site notifications for advertising. Separate from the print
 * subscription's /api/stripe/webhook, with its own signing secret, so neither
 * can affect the other; each ignores events tagged for the other.
 *
 * Events to enable on this endpoint in Stripe (docs/ADS_SETUP.md):
 *   checkout.session.completed
 *   checkout.session.async_payment_succeeded
 *   checkout.session.async_payment_failed
 *   checkout.session.expired
 *   customer.subscription.updated
 *   customer.subscription.deleted
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!adsEnabled || !adsWebhookSecret || !process.env.STRIPE_SECRET_KEY || !hasServiceRole) {
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: Stripe.Event;
  try {
    // The raw body, exactly as sent: the signature covers these bytes.
    event = getStripe().webhooks.constructEvent(await request.text(), signature, adsWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await recordAdCheckout(event.data.object);
        break;
      case "checkout.session.async_payment_failed":
        await markPaymentFailed(event.data.object);
        break;
      case "checkout.session.expired":
        await dropExpiredCheckout(event.data.object);
        break;
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncAdSubscription(event.data.object);
        // A canceled ad should leave the site now, not when a cache runs out.
        revalidateTag(SITE_ADS_CACHE_TAG, { expire: 0 });
        break;
      default:
        break;
    }
  } catch (error) {
    console.error(`[ads] ${event.type} failed:`, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Handler failed; Stripe will retry." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
