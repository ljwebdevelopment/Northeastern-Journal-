import "server-only";

import type Stripe from "stripe";
import { siteDateKey } from "@/lib/dates";
import { sendDonationReceipt, sendWelcomeEmail } from "@/lib/email/send";
import { siteConfig } from "@/lib/site-config";
import { getStripe } from "@/lib/stripe";
import { createAdminSupabase } from "@/lib/supabase/server";
import type { DonationPaymentRow, DonationRow } from "@/lib/supabase/types";
import type { Donation } from "./donation";
import { DONATIONS_PRODUCT_TAG } from "./tag";

/**
 * A donation, from the form to the receipt:
 *
 *   1. startDonation ..... saves it as "pending" and opens Stripe's payment page
 *   2. handleDonationEvent  Stripe's verified webhook confirms it, sends one
 *                          receipt per payment, and follows a monthly donation
 *                          through renewals, failed payments and cancellation
 *
 * The money is counted separately, by the Finances ledger. Every step here is
 * safe to run twice and out of order: Stripe does both.
 */

type Db = ReturnType<typeof createAdminSupabase>;
type Deps = { db?: Db; stripe?: Stripe; sendReceipt?: typeof sendDonationReceipt; sendWelcome?: typeof sendWelcomeEmail };

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? siteConfig.url;
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));
const check = (what: string, error: { message: string } | null) => {
  if (error) throw new Error(`${what} failed: ${error.message}`);
};

/** Callers check `isDonationsOpen()` and the visitor first. Returns Stripe's payment page. */
export async function startDonation(
  donation: Donation,
  consent: { ip: string; userAgent: string | null },
  { livemode, db = createAdminSupabase(), stripe = getStripe() }: Deps & { livemode: boolean }
): Promise<string> {
  const id = crypto.randomUUID();
  const { frequency, amountCents, name, email, message, newsletter } = donation;
  const { error } = await db.from("donations").insert({
    id, frequency, amount_cents: amountCents, name, email, message, livemode,
    newsletter_opt_in: newsletter,
    consent_ip: newsletter ? consent.ip : null,
    consent_user_agent: newsletter ? consent.userAgent : null,
  });
  check("Saving a donation", error);

  // The message stays with us. Stripe gets only what it needs to take the payment.
  const metadata = { product: DONATIONS_PRODUCT_TAG, donation_id: id, frequency };
  const monthly = frequency === "monthly";
  const label = `${monthly ? "Monthly donation" : "Donation"} to the ${siteConfig.name}`;
  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: monthly ? "subscription" : "payment",
        // Cards (and Apple Pay or Google Pay) only, so a payment is never left half-finished for days.
        allowed_payment_method_types: ["card"],
        // Always charged in dollars, so the receipt and Finances show exactly what was chosen.
        adaptive_pricing: { enabled: false },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: amountCents,
              product_data: { name: label },
              ...(monthly ? { recurring: { interval: "month" as const } } : {}),
            },
          },
        ],
        customer_email: email,
        client_reference_id: id,
        metadata,
        ...(monthly
          ? { subscription_data: { description: label, metadata } }
          : { submit_type: "donate" as const, payment_intent_data: { description: label, metadata } }),
        custom_text: {
          submit: { message: `${monthly ? "Repeats every month. Cancel anytime from the link in your receipt. " : ""}${siteConfig.donationTaxNote}` },
        },
        // A short life leaves less to probe with stolen cards. Stripe's minimum is 30 minutes.
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        success_url: `${site()}/donate/thanks${monthly ? "?monthly=1" : ""}`,
        cancel_url: `${site()}/donate?donation=canceled`,
      },
      { idempotencyKey: `donation-${id}` }
    );
    if (!session.url) throw new Error("Stripe returned no checkout address.");
    return session.url;
  } catch (e) {
    await db.from("donations").delete().eq("id", id).eq("status", "pending");
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

const isOurs = (tags: Stripe.Metadata | null | undefined): tags is Stripe.Metadata =>
  tags?.product === DONATIONS_PRODUCT_TAG && Boolean(tags.donation_id);

/** An invoice belongs to a donation if its subscription does. */
async function invoiceTags(invoice: Stripe.Invoice, stripe: Stripe): Promise<Stripe.Metadata | null> {
  const sub = invoice.parent?.subscription_details;
  const subscriptionId = idOf(sub?.subscription);
  if (sub?.metadata?.product || !subscriptionId) return sub?.metadata ?? null;
  return (await stripe.subscriptions.retrieve(subscriptionId)).metadata;
}

export async function handleDonationEvent(event: Stripe.Event, deps: Deps = {}): Promise<void> {
  const { db = createAdminSupabase(), stripe = getStripe() } = deps;
  const all = { ...deps, db, stripe };
  const today = siteDateKey(event.created * 1000);

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (!isOurs(session.metadata) || session.payment_status !== "paid") return;
      const donation = await confirm(session.metadata.donation_id, {
        stripe_customer_id: idOf(session.customer),
        stripe_subscription_id: idOf(session.subscription),
      }, all);
      // A monthly donation's receipt follows its invoice, the first one included.
      if (session.mode === "payment") {
        await recordPaid(donation, { id: idOf(session.payment_intent) ?? session.id, amount: session.amount_total ?? 0, day: today, livemode: event.livemode }, all);
      }
      return;
    }
    case "checkout.session.expired": {
      const session = event.data.object;
      if (!isOurs(session.metadata)) return;
      const { error } = await db.from("donations").delete().eq("id", session.metadata.donation_id).eq("status", "pending");
      check("Deleting an unpaid donation", error);
      return;
    }
    case "invoice.paid": {
      const invoice = event.data.object;
      const tags = await invoiceTags(invoice, stripe);
      if (!isOurs(tags) || invoice.amount_paid <= 0) return;
      const donation = await confirm(tags.donation_id, {
        stripe_customer_id: idOf(invoice.customer),
        stripe_subscription_id: idOf(invoice.parent?.subscription_details?.subscription),
      }, all);
      const paidAt = invoice.status_transitions?.paid_at;
      await recordPaid(donation, { id: invoice.id!, amount: invoice.amount_paid, day: paidAt ? siteDateKey(paidAt * 1000) : today, livemode: event.livemode }, all);
      return;
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      // A card declined on the payment page itself isn't a renewal: the donor just tries again there.
      if (invoice.billing_reason === "subscription_create") return;
      const tags = await invoiceTags(invoice, stripe);
      if (!isOurs(tags) || invoice.amount_due <= 0) return;
      // Kept as it is if it's already there: a retry that fails again is the same
      // missed renewal, and one that has since been paid stays paid.
      const { error } = await db.from("donation_payments").upsert(
        { stripe_payment_id: invoice.id!, donation_id: tags.donation_id, status: "failed", amount_cents: invoice.amount_due, livemode: event.livemode, failed_on: today },
        { onConflict: "stripe_payment_id", ignoreDuplicates: true }
      );
      check("Recording a failed renewal", error);
      return;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      if (!isOurs(event.data.object.metadata)) return;
      // Ask for it as it is now: these events can arrive in the wrong order.
      const sub = await stripe.subscriptions.retrieve(event.data.object.id);
      const { error } = await db
        .from("donations")
        .update({ subscription_status: sub.status, cancel_at_period_end: sub.cancel_at_period_end || Boolean(sub.cancel_at) })
        .eq("id", event.data.object.metadata.donation_id);
      check("Updating a monthly donation", error);
      return;
    }
  }
}

/** Marks it confirmed. The first time only, signs the donor up for the newsletter if they asked. */
async function confirm(
  id: string,
  ids: Pick<DonationRow, "stripe_customer_id" | "stripe_subscription_id">,
  { db, sendWelcome = sendWelcomeEmail }: Deps & { db: Db }
): Promise<DonationRow> {
  const { data: first, error } = await db
    .from("donations")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString(), ...ids })
    .eq("id", id)
    .eq("status", "pending")
    .select("*");
  check("Confirming a donation", error);
  if (first?.length) {
    if (first[0].frequency === "monthly") {
      // Unless Stripe has already told us something newer.
      const { error: statusError } = await db.from("donations").update({ subscription_status: "active" }).eq("id", id).is("subscription_status", null);
      check("Confirming a monthly donation", statusError);
    }
    if (first[0].newsletter_opt_in) await joinNewsletter(first[0], db, sendWelcome);
    return first[0];
  }
  const { data, error: readError } = await db.from("donations").select("*").eq("id", id).maybeSingle();
  check("Reading a donation", readError);
  if (!data) throw new Error(`Donation ${id} was paid but isn't in our records.`);
  return data;
}

async function recordPaid(
  donation: DonationRow,
  payment: { id: string; amount: number; day: string; livemode: boolean },
  { db, sendReceipt = sendDonationReceipt }: Deps & { db: Db }
): Promise<void> {
  const row: Partial<DonationPaymentRow> = {
    stripe_payment_id: payment.id, donation_id: donation.id, status: "paid",
    amount_cents: payment.amount, livemode: payment.livemode, paid_on: payment.day,
  };
  const { error } = await db.from("donation_payments").upsert(row, { onConflict: "stripe_payment_id", ignoreDuplicates: true });
  check("Recording a donation payment", error);
  // A renewal that failed earlier and has now gone through.
  const { error: paidError } = await db
    .from("donation_payments")
    .update({ status: "paid", amount_cents: payment.amount, paid_on: payment.day })
    .eq("stripe_payment_id", payment.id)
    .eq("status", "failed");
  check("Recording a recovered renewal", paidError);

  // Claimed before sending, so two deliveries can't both send it.
  const { data: claimed, error: claimError } = await db
    .from("donation_payments")
    .update({ receipt_sent_at: new Date().toISOString() })
    .eq("stripe_payment_id", payment.id)
    .is("receipt_sent_at", null)
    .select("stripe_payment_id");
  check("Claiming a donation receipt", claimError);
  if (!claimed?.length) return;

  let problem: string | null;
  try {
    const result = await sendReceipt({
      to: donation.email, name: donation.name, paymentId: payment.id, amountCents: payment.amount, day: payment.day,
      manageToken: donation.frequency === "monthly" ? donation.manage_token : null,
    });
    problem = result.ok ? null : result.message;
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e);
  }
  if (problem) {
    // Let go of it and fail, so Stripe's retry sends it.
    await db.from("donation_payments").update({ receipt_sent_at: null }).eq("stripe_payment_id", payment.id);
    throw new Error(`Donation receipt failed: ${problem}`);
  }
}

/**
 * Only for a donor who checked the box. A problem here is logged, not thrown:
 * the donation still has to be recorded and its receipt sent.
 */
async function joinNewsletter(donation: DonationRow, db: Db, sendWelcome: typeof sendWelcomeEmail): Promise<void> {
  const { data: existing, error: readError } = await db.from("subscribers").select("id, status").eq("email", donation.email).maybeSingle();
  if (readError) return console.error("[donate] newsletter lookup failed:", readError.message);
  if (existing?.status === "confirmed" || existing?.status === "bounced") return;
  const fields = {
    status: "confirmed" as const, confirmed_at: new Date().toISOString(), unsubscribed_at: null, source: "donate",
    consent_ip: donation.consent_ip, consent_user_agent: donation.consent_user_agent,
  };
  const { data, error } = existing
    ? await db.from("subscribers").update(fields).eq("id", existing.id).select("unsubscribe_token")
    : await db.from("subscribers").insert({ email: donation.email, name: donation.name, ...fields }).select("unsubscribe_token");
  if (error || !data?.length) return console.error("[donate] newsletter signup failed:", error?.message);
  try {
    const sent = await sendWelcome(donation.email, data[0].unsubscribe_token);
    if (!sent.ok) console.error("[donate] welcome email failed:", sent.message);
  } catch (e) {
    console.error("[donate] welcome email failed:", e instanceof Error ? e.message : e);
  }
}
