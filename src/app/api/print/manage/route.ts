import { NextResponse, type NextRequest } from "next/server";
import { siteConfig } from "@/lib/site-config";
import { createAdminSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";
import { getStripe, isStripeConfigured } from "@/lib/stripe";

/**
 * "Manage your subscription" from the confirmation email. Looks up the
 * subscriber by the unguessable token in the link and opens Stripe's hosted
 * page, where they can change their mailing address or card, or cancel.
 * Changes flow back through the webhook (customer.updated, subscription.*).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? siteConfig.url;
  const fail = () => NextResponse.redirect(`${site}/subscribe?print=manage-invalid#print`, 303);

  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!UUID.test(token) || !isStripeConfigured || !hasServiceRole) return fail();

  const { data: row } = await createAdminSupabase()
    .from("print_subscribers")
    .select("stripe_customer_id")
    .eq("manage_token", token)
    .maybeSingle();
  if (!row) return fail();

  try {
    const portal = await getStripe().billingPortal.sessions.create({
      customer: row.stripe_customer_id,
      return_url: `${site}/subscribe`,
    });
    return NextResponse.redirect(portal.url, 303);
  } catch (error) {
    console.error(
      "[print] portal session failed:",
      error instanceof Error ? error.message : error
    );
    return fail();
  }
}
