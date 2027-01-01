import "server-only";

import { isResendConfigured } from "@/lib/email/resend";
import { financeWebhookSecret, isLiveKey } from "@/lib/finances/stripe-ledger";
import { captchaProvider } from "@/lib/security/captcha";
import { hasServiceRole, isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * The one switch for taking donations online: DONATIONS_CHECKOUT_ENABLED, off
 * unless it is exactly "true". While off, /donate sends and stores nothing and
 * /api/donate/checkout refuses. The webhook and the manage link keep working,
 * so switching off never strands someone who already gives monthly.
 */
export const donationsEnabled = process.env.DONATIONS_CHECKOUT_ENABLED?.trim().toLowerCase() === "true";

export const donationsWebhookSecret = process.env.STRIPE_DONATIONS_WEBHOOK_SECRET?.trim() ?? "";
const hasStripeKey = Boolean(process.env.STRIPE_SECRET_KEY?.trim());

/** Enough to handle what Stripe sends, whether or not new donations are open. */
export const canHandleDonations = Boolean(hasStripeKey && donationsWebhookSecret && hasServiceRole);

/** What still has to be set up before donations can open, in plain words. */
export function missingDonationsSetup(): string[] {
  const missing: string[] = [];
  if (!donationsEnabled) missing.push("DONATIONS_CHECKOUT_ENABLED is not set to true");
  if (!hasStripeKey) missing.push("STRIPE_SECRET_KEY is missing");
  else if (!isLiveKey && process.env.VERCEL_ENV === "production") {
    // A donor would believe they had given, and nobody would be charged.
    missing.push("STRIPE_SECRET_KEY is a test key, which can't take real donations on the live site");
  }
  if (!donationsWebhookSecret) missing.push("STRIPE_DONATIONS_WEBHOOK_SECRET is missing");
  if (isLiveKey && !financeWebhookSecret) missing.push("STRIPE_FINANCE_WEBHOOK_SECRET is missing, so donations wouldn't be counted in Finances");
  if (!isSupabaseConfigured || !hasServiceRole) missing.push("The Supabase keys are missing");
  if (!isResendConfigured) missing.push("RESEND_API_KEY is missing, so receipts can't be sent");
  if (captchaProvider() !== "turnstile") missing.push("The Cloudflare Turnstile keys are missing (bot protection)");
  return missing;
}

/** True only when the switch is on *and* everything it needs is in place. */
export const isDonationsOpen = (): boolean => missingDonationsSetup().length === 0;
