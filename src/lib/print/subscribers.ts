import "server-only";

import type Stripe from "stripe";
import { createAdminSupabase } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/site-config";
import { siteDateKey } from "@/lib/dates";
import { getStripe, PRINT_PRODUCT_TAG } from "@/lib/stripe";
import { firstIssueMonth, issueDate } from "./first-issue";
import { sendPrintWelcomeEmail } from "@/lib/email/send";
import type { PrintSubscriberRow } from "@/lib/supabase/types";

/**
 * Keeps `print_subscribers` in step with Stripe. Called only from the Stripe
 * webhook, after its signature has been checked. Every function is safe to
 * run twice for the same event (Stripe retries deliveries).
 */

/** The Sunday Letter choice offered on the checkout page. */
export const SUNDAY_LETTER_FIELD = "sunday_letter";

function addressFields(address: Stripe.Address | null | undefined) {
  return {
    address_line1: address?.line1?.trim() ?? "",
    address_line2: address?.line2?.trim() || null,
    city: address?.city?.trim() ?? "",
    state: address?.state?.trim() ?? "",
    postal_code: address?.postal_code?.trim() ?? "",
    country: address?.country ?? "US",
  };
}

/** Billing period end: on current API versions it lives on the subscription item. */
function periodEnd(sub: Stripe.Subscription): string | null {
  const end = sub.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
}

function subscriptionFields(sub: Stripe.Subscription) {
  return {
    status: sub.status,
    cancel_at_period_end: sub.cancel_at_period_end || Boolean(sub.cancel_at),
    current_period_end: periodEnd(sub),
    canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
  };
}

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);

/**
 * checkout.session.completed: a new subscriber. Saves them, copies their
 * mailing address onto the Stripe customer (so the "manage" page can edit
 * it), signs them up to the Sunday Letter if they asked, and sends the
 * confirmation email once.
 */
export async function recordCheckout(session: Stripe.Checkout.Session): Promise<void> {
  if (session.mode !== "subscription" || session.metadata?.product !== PRINT_PRODUCT_TAG) return;

  const subscriptionId = idOf(session.subscription);
  const customerId = idOf(session.customer);
  if (!subscriptionId || !customerId) throw new Error("Checkout session has no subscription or customer.");

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  const shipping = session.collected_information?.shipping_details;
  const name = (shipping?.name || session.customer_details?.name || "").trim();
  const email = (session.customer_details?.email ?? "").trim().toLowerCase();
  const address = addressFields(shipping?.address ?? session.customer_details?.address);
  const wantsLetter =
    session.custom_fields?.find((f) => f.key === SUNDAY_LETTER_FIELD)?.dropdown?.value === "yes";

  const signedUp = siteDateKey(new Date(session.created * 1000));
  const first = firstIssueMonth(signedUp, siteConfig.printSubscription);

  const supabase = createAdminSupabase();
  const { data: row, error } = await supabase
    .from("print_subscribers")
    .upsert(
      {
        stripe_customer_id: customerId,
        stripe_subscription_id: subscriptionId,
        name,
        email,
        ...address,
        ...subscriptionFields(subscription),
        first_issue: issueDate(first),
        sunday_letter_opt_in: wantsLetter,
      },
      { onConflict: "stripe_subscription_id" }
    )
    .select("id, manage_token, confirmation_sent_at")
    .single();
  if (error || !row) throw new Error(`Saving print subscriber failed: ${error?.message}`);

  // So the reader can update it later on Stripe's "manage subscription" page.
  if (shipping?.address) {
    await stripe.customers.update(customerId, {
      name,
      shipping: { name, address: shipping.address as Stripe.AddressParam },
    });
  }

  if (wantsLetter) await joinSundayLetter(email, name);

  if (row.confirmation_sent_at) return;
  // Claim the email first, so two overlapping deliveries can't both send it.
  const { data: claimed } = await supabase
    .from("print_subscribers")
    .update({ confirmation_sent_at: new Date().toISOString() })
    .eq("id", row.id)
    .is("confirmation_sent_at", null)
    .select("id")
    .maybeSingle();
  if (!claimed) return;

  const result = await sendPrintWelcomeEmail({
    to: email,
    name,
    firstIssue: first,
    address,
    manageToken: row.manage_token,
    sundayLetter: wantsLetter,
  });
  if (!result.ok) {
    // Release the claim and fail, so Stripe retries the delivery later.
    await supabase.from("print_subscribers").update({ confirmation_sent_at: null }).eq("id", row.id);
    throw new Error(`Print confirmation email failed: ${result.message}`);
  }
}

/** customer.subscription.updated / deleted: renewals, failed payments, cancellations. */
export async function syncSubscription(sub: Stripe.Subscription): Promise<void> {
  if (sub.metadata?.product !== PRINT_PRODUCT_TAG) return;
  const { error } = await createAdminSupabase()
    .from("print_subscribers")
    .update(subscriptionFields(sub))
    .eq("stripe_subscription_id", sub.id);
  if (error) throw new Error(`Updating print subscription failed: ${error.message}`);
}

/** customer.updated: a reader changed their mailing address or email on the manage page. */
export async function syncCustomer(customer: Stripe.Customer): Promise<void> {
  const update: Partial<PrintSubscriberRow> = {};
  if (customer.shipping?.address?.line1) {
    Object.assign(update, addressFields(customer.shipping.address));
    if (customer.shipping.name) update.name = customer.shipping.name.trim();
  }
  if (customer.email) update.email = customer.email.trim().toLowerCase();
  if (Object.keys(update).length === 0) return;

  const { error } = await createAdminSupabase()
    .from("print_subscribers")
    .update(update)
    .eq("stripe_customer_id", customer.id);
  if (error) throw new Error(`Updating print subscriber address failed: ${error.message}`);
}

/**
 * Adds a print subscriber to the Sunday Letter, as they chose at checkout.
 * Leaves anyone already subscribed alone; re-subscribes someone who had left.
 */
async function joinSundayLetter(email: string, name: string): Promise<void> {
  const supabase = createAdminSupabase();
  const { data: existing } = await supabase
    .from("subscribers")
    .select("id, status")
    .eq("email", email)
    .maybeSingle();
  if (existing?.status === "confirmed") return;

  const now = new Date().toISOString();
  const fields = { status: "confirmed" as const, confirmed_at: now, unsubscribed_at: null, source: "print_checkout" };
  const { error } = existing
    ? await supabase.from("subscribers").update(fields).eq("id", existing.id)
    : await supabase.from("subscribers").insert({ email, name: name || null, ...fields });
  if (error) console.error("[print] Sunday Letter signup failed:", error.message);
}
