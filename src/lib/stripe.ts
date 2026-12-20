import "server-only";

import Stripe from "stripe";

/**
 * Stripe, for the print subscription.
 *
 * Keys live only in Vercel's environment settings, never in the code:
 *   STRIPE_SECRET_KEY       sk_live_… (or sk_test_… on previews)
 *   STRIPE_WEBHOOK_SECRET   whsec_…  from the webhook endpoint in Stripe
 *   STRIPE_PRINT_PRICE_ID   price_…  the $100/year Price
 * See docs/STRIPE_SETUP.md.
 */
const secretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
export const printPriceId = process.env.STRIPE_PRINT_PRICE_ID?.trim() ?? "";
export const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

/** True when checkout can be offered: a key and a price to sell. */
export const isStripeConfigured = Boolean(secretKey && printPriceId);

/** Marks our Checkout Sessions and subscriptions, so the webhook ignores anything else in the account. */
export const PRINT_PRODUCT_TAG = "print_subscription";

let client: Stripe | null = null;

/** Created on first use, so a build without keys never needs them. */
export function getStripe(): Stripe {
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set.");
  client ??= new Stripe(secretKey, { appInfo: { name: "Northeastern Journal" } });
  return client;
}
