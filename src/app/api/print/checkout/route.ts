import { NextResponse, type NextRequest } from "next/server";
import { siteConfig } from "@/lib/site-config";
import { createAdminSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";
import { getStripe, isStripeConfigured, printPriceId, PRINT_PRODUCT_TAG } from "@/lib/stripe";
import { SUNDAY_LETTER_FIELD } from "@/lib/print/subscribers";

/**
 * Starts a print subscription: creates a Stripe Checkout Session and sends
 * the reader to Stripe's hosted payment page. A plain form POST from the
 * Subscribe button, so it works without JavaScript.
 *
 * Stripe's page collects the card, email, and the full name and US mailing
 * address (required; other countries can't be chosen). Nothing is stored
 * here until Stripe confirms the payment through the webhook.
 */
export const runtime = "nodejs";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? siteConfig.url;
const back = (state: string) =>
  NextResponse.redirect(`${site()}/subscribe?print=${state}#print`, 303);

export async function POST(request: NextRequest) {
  if (!isStripeConfigured) return back("unavailable");

  // A light brake on scripted session creation (each one is a Stripe API call).
  if (hasServiceRole) {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const { data: allowed } = await createAdminSupabase().rpc("check_rate_limit", {
      limit_key: `print-checkout:ip:${ip}`,
      max_hits: 10,
      window_seconds: 600,
    });
    if (allowed === false) return back("busy");
  }

  const { printSubscription } = siteConfig;
  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: printPriceId, quantity: 1 }],
      // The paper is mailed: name and full US address are required.
      shipping_address_collection: { allowed_countries: ["US"] },
      billing_address_collection: "auto",
      custom_fields: [
        {
          key: SUNDAY_LETTER_FIELD,
          type: "dropdown",
          label: { type: "custom", custom: "Also get the Sunday Letter? (free weekly email)" },
          dropdown: {
            default_value: "no",
            options: [
              { label: "No thanks", value: "no" },
              { label: "Yes, send it", value: "yes" },
            ],
          },
        },
      ],
      custom_text: {
        shipping_address: {
          message:
            "We mail your copy of the paper here every month. US addresses only; postage is included.",
        },
        submit: {
          message: `Renews at $${printSubscription.priceYearly} a year. Update your address or cancel any time from the link in your confirmation email.`,
        },
      },
      allow_promotion_codes: true,
      metadata: { product: PRINT_PRODUCT_TAG },
      subscription_data: {
        description: `${siteConfig.name}: ${printSubscription.name}`,
        metadata: { product: PRINT_PRODUCT_TAG },
      },
      success_url: `${site()}/subscribe/print/thanks`,
      cancel_url: `${site()}/subscribe?print=canceled#print`,
    });
    if (!session.url) return back("error");
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    console.error(
      "[print] checkout session failed:",
      error instanceof Error ? error.message : error
    );
    return back("error");
  }
}
