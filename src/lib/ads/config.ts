import "server-only";

import { hasServiceRole, isSupabaseConfigured } from "@/lib/supabase/env";
import { hasCheckoutCaptcha } from "@/lib/security/captcha";
import { allAdChoices } from "./pricing";
import { isRealPriceId, stripePriceId } from "./stripe-prices";

/**
 * The one switch for selling ads online: ADS_CHECKOUT_ENABLED, off unless it
 * is exactly "true". While off, the page sends nothing, every /api/ads route
 * refuses, and no advertiser's ad is shown on the site.
 */
export const adsEnabled = process.env.ADS_CHECKOUT_ENABLED?.trim().toLowerCase() === "true";

export const adsWebhookSecret = process.env.STRIPE_ADS_WEBHOOK_SECRET?.trim() ?? "";

/** Marks our Checkout Sessions and subscriptions, so each webhook handles only its own. */
export const ADS_PRODUCT_TAG = "advertising";

/** What still has to be set up before checkout can open, in plain words. */
export function missingAdsSetup(): string[] {
  const missing: string[] = [];
  if (!adsEnabled) missing.push("ADS_CHECKOUT_ENABLED is not set to true");
  if (!process.env.STRIPE_SECRET_KEY?.trim()) missing.push("STRIPE_SECRET_KEY is missing");
  if (!adsWebhookSecret) missing.push("STRIPE_ADS_WEBHOOK_SECRET is missing");
  if (!isSupabaseConfigured || !hasServiceRole) missing.push("The Supabase keys are missing");
  if (!hasCheckoutCaptcha()) missing.push("The Cloudflare Turnstile keys are missing (bot protection)");
  const placeholders = allAdChoices().filter((c) => !isRealPriceId(stripePriceId(c))).length;
  if (placeholders > 0) missing.push(`${placeholders} of ${allAdChoices().length} Stripe price IDs are still placeholders`);
  return missing;
}

/** True only when the switch is on *and* everything it needs is in place. */
export const isAdsCheckoutOpen = (): boolean => missingAdsSetup().length === 0;
