import "server-only";

import type Stripe from "stripe";
import { siteConfig } from "@/lib/site-config";
import { getStripe } from "@/lib/stripe";
import { createAdminSupabase } from "@/lib/supabase/server";
import type { AdOrderRow } from "@/lib/supabase/types";
import { ADS_PRODUCT_TAG } from "./config";
import type { AdDetails } from "./details";
import { ACCEPTED, EXTENSION, MAX_AD_BYTES, readPixelSize, sniffType, type AdFileType, type AdSlotKind } from "./files";
import { PLACEMENT_LABEL, priceOf, sizeLabel, toAdChoice, type AdChoice } from "./pricing";
import { stripePriceId } from "./stripe-prices";

/**
 * An ad order, from the form to the paid record:
 *
 *   1. startOrder ........ saves the order as unpaid and hands back one-time
 *                          links for sending the images straight to private
 *                          storage (they can be too big to go through a route)
 *   2. finishOrder ....... checks the files that actually arrived, then opens
 *                          a Stripe Checkout page at the price we look up
 *   3. recordAdCheckout .. the webhook marks it paid, "pending review"
 *
 * Callers must check `isAdsCheckoutOpen()` first. The webhook steps are safe
 * to run twice, and out of order: Stripe does both.
 */

export const AD_BUCKET = "ad-images";

type Db = ReturnType<typeof createAdminSupabase>;

/** A problem worth showing the advertiser, in words meant for them. */
export class AdOrderError extends Error {}

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? siteConfig.url;

export function describeChoice(choice: AdChoice): string {
  const what = choice.printSize ? `${PLACEMENT_LABEL[choice.placement]}, ${sizeLabel(choice.printSize)}` : PLACEMENT_LABEL.site;
  return `${what} (${choice.billing})`;
}

export async function startOrder(
  choice: AdChoice,
  details: AdDetails,
  /** The type of file coming for each space. "site" for print reuses the site image. */
  files: { site: AdFileType | null; print: AdFileType | "site" | null },
  db: Db = createAdminSupabase()
) {
  const id = crypto.randomUUID();
  const path = (kind: AdSlotKind, type: AdFileType) => `${id}/${kind}.${EXTENSION[type]}`;
  const sitePath = files.site ? path("site", files.site) : null;
  const printPath = files.print === "site" ? sitePath : files.print ? path("print", files.print) : null;

  const { data: order, error } = await db
    .from("ad_orders")
    .insert({
      id,
      placement: choice.placement,
      print_size: choice.printSize,
      billing: choice.billing,
      amount_cents: priceOf(choice) * 100,
      business_name: details.businessName,
      contact_name: details.contactName,
      email: details.email,
      phone: details.phone,
      website_url: details.websiteUrl,
      site_image_path: sitePath,
      print_image_path: printPath,
    })
    .select("id, checkout_token")
    .single();
  if (error || !order) throw new Error(`Saving the ad order failed: ${error?.message}`);

  const uploads: { kind: AdSlotKind; url: string }[] = [];
  const wanted: [AdSlotKind, string | null][] = [
    ["site", sitePath],
    ["print", printPath === sitePath ? null : printPath],
  ];
  for (const [kind, target] of wanted) {
    if (!target) continue;
    const { data, error: linkError } = await db.storage.from(AD_BUCKET).createSignedUploadUrl(target);
    if (linkError || !data) throw new Error(`Preparing the upload failed: ${linkError?.message}`);
    uploads.push({ kind, url: data.signedUrl });
  }
  return { orderId: order.id, token: order.checkout_token, uploads };
}

const pathsOf = (order: Pick<AdOrderRow, "site_image_path" | "print_image_path">) => [
  ...new Set([order.site_image_path, order.print_image_path].filter((p): p is string => Boolean(p))),
];

/** Deletes an unpaid order and its images. Never touches one that has been paid for. */
async function discardOrder(order: Pick<AdOrderRow, "id" | "site_image_path" | "print_image_path">, db: Db) {
  const { data, error } = await db
    .from("ad_orders")
    .delete()
    .eq("id", order.id)
    .eq("payment_status", "unpaid")
    .select("id");
  if (error) throw new Error(`Deleting an unpaid ad order failed: ${error.message}`);
  if (!data?.length) return;
  const { error: fileError } = await db.storage.from(AD_BUCKET).remove(pathsOf(order));
  if (fileError) console.error(`[ads] images of deleted order ${order.id} remain:`, fileError.message);
}

/** Checks a stored file's real bytes: type, size, and that an image is readable. */
async function checkStoredFile(path: string, kind: AdSlotKind, db: Db) {
  const { data, error } = await db.storage.from(AD_BUCKET).download(path);
  if (error || !data) throw new AdOrderError("An image didn't finish uploading. Please try again.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  const type = sniffType(bytes);
  const readable = type === "application/pdf" || readPixelSize(bytes) !== null;
  const honest = type !== null && path.endsWith(`.${EXTENSION[type]}`);
  if (!type || !honest || !readable || !ACCEPTED[kind].includes(type) || bytes.length > MAX_AD_BYTES) {
    throw new AdOrderError(
      kind === "site"
        ? "We couldn't read your site ad. Please use a JPG or PNG image up to 20 MB."
        : "We couldn't read your print ad. Please use a JPG, PNG, or PDF up to 20 MB."
    );
  }
}

/** The Stripe Price must charge exactly what the page shows, or we don't sell. */
async function checkedPrice(choice: AdChoice, stripe: Stripe): Promise<string> {
  const id = stripePriceId(choice);
  const price = await stripe.prices.retrieve(id);
  const interval = choice.billing === "monthly" ? "month" : "year";
  const matches =
    price.active &&
    price.currency === "usd" &&
    price.unit_amount === priceOf(choice) * 100 &&
    price.recurring?.interval === interval &&
    price.recurring.interval_count === 1;
  if (!matches) throw new Error(`Stripe price ${id} doesn't match "${describeChoice(choice)}" in pricing.ts.`);
  return id;
}

/** Returns the address of Stripe's payment page. */
export async function finishOrder(
  orderId: string,
  token: string,
  { db = createAdminSupabase(), stripe = getStripe() }: { db?: Db; stripe?: Stripe } = {}
): Promise<string> {
  const { data: order, error } = await db
    .from("ad_orders")
    .select("*")
    .eq("id", orderId)
    .eq("checkout_token", token)
    .eq("payment_status", "unpaid")
    .maybeSingle();
  if (error) throw new Error(`Reading the ad order failed: ${error.message}`);
  if (!order) throw new AdOrderError("We couldn't find that order. Please start again.");

  try {
    if (order.site_image_path) await checkStoredFile(order.site_image_path, "site", db);
    if (order.print_image_path && order.print_image_path !== order.site_image_path) {
      await checkStoredFile(order.print_image_path, "print", db);
    }
  } catch (problem) {
    await discardOrder(order, db);
    throw problem;
  }

  const choice = toAdChoice(order.placement, order.print_size, order.billing);
  if (!choice) throw new Error(`Ad order ${orderId} isn't something we sell.`);

  // `placement` tells the Finances ledger which kind of ad the money is for.
  const metadata = { product: ADS_PRODUCT_TAG, order_id: order.id, placement: choice.placement };
  const session = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
      line_items: [{ price: await checkedPrice(choice, stripe), quantity: 1 }],
      customer_email: order.email,
      client_reference_id: order.id,
      metadata,
      subscription_data: { description: `${siteConfig.name} advertising: ${describeChoice(choice)}`, metadata },
      custom_text: {
        submit: {
          message: `Renews ${choice.billing === "monthly" ? "every month" : "every year"} until canceled. We review every ad before it runs.`,
        },
      },
      success_url: `${site()}/advertise/thanks`,
      cancel_url: `${site()}/advertise?ad=canceled`,
    },
    // Pressing the button twice opens the same payment page, not two.
    { idempotencyKey: `ad-order-${order.id}` }
  );
  if (!session.url) throw new Error("Stripe returned no checkout address.");
  return session.url;
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

function subscriptionFields(sub: Stripe.Subscription) {
  const end = sub.items?.data?.[0]?.current_period_end;
  return {
    stripe_subscription_id: sub.id,
    stripe_customer_id: idOf(sub.customer),
    subscription_status: sub.status,
    cancel_at_period_end: sub.cancel_at_period_end || Boolean(sub.cancel_at),
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
  };
}

const isOurs = (thing: { metadata?: Stripe.Metadata | null }) => thing.metadata?.product === ADS_PRODUCT_TAG;

/**
 * checkout.session.completed / async_payment_succeeded.
 * The order becomes "paid" only when Stripe says the money is in, and stays
 * "pending_review" until an editor decides.
 */
export async function recordAdCheckout(
  session: Stripe.Checkout.Session,
  { db = createAdminSupabase(), stripe = getStripe() }: { db?: Db; stripe?: Stripe } = {}
): Promise<void> {
  if (!isOurs(session)) return;
  const orderId = session.metadata?.order_id;
  const subscriptionId = idOf(session.subscription);
  if (!orderId || !subscriptionId) throw new Error("Ad checkout has no order or subscription.");

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const paid = session.payment_status === "paid";
  const query = db
    .from("ad_orders")
    .update({
      ...subscriptionFields(subscription),
      ...(paid
        ? {
            payment_status: "paid" as const,
            paid_at: new Date(session.created * 1000).toISOString(),
            amount_cents: session.amount_total ?? undefined,
          }
        : { payment_status: "processing" as const }),
    })
    .eq("id", orderId);
  // A late "still processing" must not undo a payment.
  const { data, error } = await (paid ? query : query.neq("payment_status", "paid")).select("id");
  if (error) throw new Error(`Recording the paid ad failed: ${error.message}`);
  if (paid && !data?.length) throw new Error(`Paid ad order ${orderId} is not in the database.`);
}

/** checkout.session.async_payment_failed: a bank payment bounced. Unpaid again, so the clean-up removes it. */
export async function markPaymentFailed(session: Stripe.Checkout.Session, db: Db = createAdminSupabase()) {
  const orderId = session.metadata?.order_id;
  if (!isOurs(session) || !orderId) return;
  const { error } = await db
    .from("ad_orders")
    .update({ payment_status: "unpaid" })
    .eq("id", orderId)
    .eq("payment_status", "processing");
  if (error) throw new Error(`Recording the failed ad payment failed: ${error.message}`);
}

/** customer.subscription.updated / deleted: renewals, failed payments, cancellations. */
export async function syncAdSubscription(
  sub: Stripe.Subscription,
  { db = createAdminSupabase(), stripe = getStripe() }: { db?: Db; stripe?: Stripe } = {}
): Promise<void> {
  if (!isOurs(sub) || !sub.metadata.order_id) return;
  // Ask for the current state: events can arrive in the wrong order.
  const current = await stripe.subscriptions.retrieve(sub.id);
  const { error } = await db.from("ad_orders").update(subscriptionFields(current)).eq("id", sub.metadata.order_id);
  if (error) throw new Error(`Updating the ad subscription failed: ${error.message}`);
}

/** checkout.session.expired: they never paid, so nothing of theirs is kept. */
export async function dropExpiredCheckout(session: Stripe.Checkout.Session, db: Db = createAdminSupabase()) {
  const orderId = session.metadata?.order_id;
  if (!isOurs(session) || !orderId) return;
  const { data: order } = await db
    .from("ad_orders")
    .select("id, site_image_path, print_image_path")
    .eq("id", orderId)
    .maybeSingle();
  if (order) await discardOrder(order, db);
}

/** Older than any payment page or webhook retry could still need. */
const UNFINISHED_DAYS = 7;

/** Daily clean-up of orders that never reached, or never finished, payment. */
export async function purgeUnfinishedOrders(db: Db = createAdminSupabase(), now = Date.now()): Promise<number> {
  const before = new Date(now - UNFINISHED_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("ad_orders")
    .select("id, site_image_path, print_image_path")
    .eq("payment_status", "unpaid")
    .lt("created_at", before)
    .limit(500);
  if (error) throw new Error(`Finding unfinished ad orders failed: ${error.message}`);
  for (const order of data ?? []) await discardOrder(order, db);
  return data?.length ?? 0;
}
