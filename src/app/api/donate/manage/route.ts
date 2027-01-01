import { NextResponse, type NextRequest } from "next/server";
import { canHandleDonations } from "@/lib/donations/config";
import { siteConfig } from "@/lib/site-config";
import { getStripe } from "@/lib/stripe";
import { createAdminSupabase } from "@/lib/supabase/server";

/**
 * "Manage or cancel" from a monthly donor's receipt. Finds the donation by the
 * unguessable token in the link and opens Stripe's own page, where the donor
 * can change their card or cancel. Works even while new donations are off.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? siteConfig.url;
  const fail = () => NextResponse.redirect(`${site}/donate?donation=manage-invalid`, 303);

  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!UUID.test(token) || !canHandleDonations) return fail();

  const { data } = await createAdminSupabase().from("donations").select("stripe_customer_id").eq("manage_token", token).maybeSingle();
  if (!data?.stripe_customer_id) return fail();

  try {
    const portal = await getStripe().billingPortal.sessions.create({ customer: data.stripe_customer_id, return_url: `${site}/donate` });
    return NextResponse.redirect(portal.url, 303);
  } catch (error) {
    console.error("[donate] portal session failed:", error instanceof Error ? error.message : error);
    return fail();
  }
}
