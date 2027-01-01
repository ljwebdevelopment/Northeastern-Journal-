import "server-only";

import type Stripe from "stripe";
import { ADS_PRODUCT_TAG } from "@/lib/ads/config";
import { DONATIONS_PRODUCT_TAG } from "@/lib/donations/tag";
import { siteDateKey } from "@/lib/dates";
import { getStripe, PRINT_PRODUCT_TAG } from "@/lib/stripe";
import { createAdminSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";
import type { FinanceEntryRow } from "@/lib/supabase/types";
import type { Kind, Source } from "./labels";

/**
 * Stripe → the ledger.
 *
 * Stripe keeps its own ledger, "balance transactions": one line for every
 * payment, refund, chargeback, fee and bank transfer, with the exact fee. We
 * store one row for each. The webhook, the first import, the nightly catch-up
 * and the check all go by that same line and its ID, so however a payment
 * reaches us it is recorded once.
 */

type Db = ReturnType<typeof createAdminSupabase>;
type Deps = { db?: Db; stripe?: Stripe };
type Txn = Stripe.BalanceTransaction;

export const financeWebhookSecret = process.env.STRIPE_FINANCE_WEBHOOK_SECRET?.trim() ?? "";

/** Test payments must never count, so a test key never reaches the ledger. */
export const isLiveKey = /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "");

/** What still has to be set up, in plain words. */
export function missingFinanceSetup(): string[] {
  const missing: string[] = [];
  if (!process.env.STRIPE_SECRET_KEY?.trim()) missing.push("STRIPE_SECRET_KEY is missing");
  else if (!isLiveKey) missing.push("STRIPE_SECRET_KEY is a test key. Test payments are never recorded here");
  if (!financeWebhookSecret) missing.push("STRIPE_FINANCE_WEBHOOK_SECRET is missing");
  if (!hasServiceRole) missing.push("SUPABASE_SERVICE_ROLE_KEY is missing");
  return missing;
}

/** Enough to read from Stripe (import and check). The webhook needs its secret as well. */
export const canReadStripe = isLiveKey && hasServiceRole;

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

/** What a Stripe line means for us. Anything unfamiliar is kept aside, never guessed at. */
export function kindOf(txn: Pick<Txn, "type" | "reporting_category" | "currency">): Kind {
  if (txn.currency !== "usd") return "unknown";
  const { type } = txn;
  if (type === "charge" || type === "payment") return "income";
  if (["refund", "payment_refund", "refund_failure", "payment_failure_refund", "payment_reversal"].includes(type)) return "refund";
  if (type === "adjustment") return /^dispute/.test(txn.reporting_category) ? "chargeback" : "unknown";
  if (type === "stripe_fee" || type === "stripe_fx_fee" || type === "tax_fee") return "stripe_fee";
  // Money moving between Stripe and our bank, or held and released inside Stripe.
  if (/^(payout|topup|reserve_|payment_network_reserve_)/.test(type)) return "transfer";
  return "unknown";
}

/** The tags set when a payment was sold, which say what it was for. */
async function tagsOf(charge: Stripe.Charge, stripe: Stripe): Promise<Stripe.Metadata> {
  let tags: Stripe.Metadata = charge.metadata ?? {};
  const intent = idOf(charge.payment_intent);
  if (!tags.product && intent) {
    // First payments and renewals alike belong to an invoice, which carries the subscription's tags.
    const { data } = await stripe.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: intent },
      expand: ["data.invoice"],
      limit: 1,
    });
    const invoice = data[0]?.invoice;
    const sub = invoice && typeof invoice === "object" && !invoice.deleted ? invoice.parent?.subscription_details : null;
    tags = sub?.metadata ?? {};
    const subscriptionId = idOf(sub?.subscription);
    if (!tags.product && subscriptionId) tags = (await stripe.subscriptions.retrieve(subscriptionId)).metadata;
  }
  return tags;
}

function sourceOf(tags: Stripe.Metadata): Source {
  if (tags.product === DONATIONS_PRODUCT_TAG) return tags.frequency === "monthly" ? "donation_monthly" : "donation_one_time";
  if (tags.product === PRINT_PRODUCT_TAG) return "print_subscription";
  if (tags.product === ADS_PRODUCT_TAG) {
    if (tags.placement === "site") return "site_ad";
    if (tags.placement === "print") return "print_ad";
    if (tags.placement === "both") return "bundle";
  }
  return "other";
}

async function findByCharge(chargeId: string, db: Db) {
  const { data, error } = await db
    .from("finance_entries")
    .select("id, source, counterparty, customer_email, stripe_customer_id")
    .eq("stripe_charge_id", chargeId)
    .eq("kind", "income")
    .maybeSingle();
  if (error) throw new Error(`Looking up a payment failed: ${error.message}`);
  return data;
}

/** Records one Stripe line. Returns false if it was already there. */
export async function recordTransaction(txn: Txn, { db = createAdminSupabase(), stripe = getStripe() }: Deps = {}): Promise<boolean> {
  const { data: existing, error: readError } = await db
    .from("finance_entries")
    .select("id")
    .eq("stripe_balance_transaction_id", txn.id)
    .maybeSingle();
  if (readError) throw new Error(`Reading the ledger failed: ${readError.message}`);
  if (existing) return false;

  const kind = kindOf(txn);
  const entry: Partial<FinanceEntryRow> = {
    kind,
    origin: "stripe",
    occurred_on: siteDateKey(txn.created * 1000),
    occurred_at: new Date(txn.created * 1000).toISOString(),
    amount_cents: txn.amount,
    fee_cents: txn.fee,
    description: (kind === "unknown" ? `${txn.type} (${txn.currency.toUpperCase()}): ${txn.description ?? ""}` : txn.description)?.slice(0, 1000) ?? null,
    payment_method: "stripe",
    stripe_balance_transaction_id: txn.id,
    stripe_object_id: idOf(txn.source),
  };

  if (kind === "income") {
    const charge =
      typeof txn.source === "object" && txn.source?.object === "charge"
        ? txn.source
        : await stripe.charges.retrieve(idOf(txn.source)!);
    entry.stripe_charge_id = charge.id;
    const tags = await tagsOf(charge, stripe);
    entry.source = sourceOf(tags);
    entry.stripe_customer_id = idOf(charge.customer);
    entry.customer_email = charge.billing_details?.email ?? charge.receipt_email;
    entry.counterparty = (charge.billing_details?.name || entry.customer_email || null)?.slice(0, 200) ?? null;
    if (tags.product === DONATIONS_PRODUCT_TAG && tags.donation_id) {
      // The name and email the donor gave us, not the ones on the card, which can change between renewals.
      const { data: donation, error } = await db.from("donations").select("id, name, email").eq("id", tags.donation_id).maybeSingle();
      if (error) throw new Error(`Looking up a donation failed: ${error.message}`);
      if (donation) Object.assign(entry, { donation_id: donation.id, counterparty: donation.name, customer_email: donation.email });
    }
  } else if (kind === "refund" || kind === "chargeback") {
    const source = typeof txn.source === "object" ? txn.source : null;
    const chargeId = source && "charge" in source ? idOf(source.charge as string | { id: string } | null) : null;
    if (chargeId) {
      let original = await findByCharge(chargeId, db);
      if (!original) {
        // The refund got here first. Record the payment, so there is something to link to.
        const charge = await stripe.charges.retrieve(chargeId);
        const paid = idOf(charge.balance_transaction);
        if (paid) await recordById(paid, { db, stripe });
        original = await findByCharge(chargeId, db);
      }
      if (!original) throw new Error(`The payment ${chargeId} behind ${txn.id} could not be recorded.`);
      entry.stripe_charge_id = chargeId;
      entry.original_entry_id = original.id;
      entry.source = original.source;
      entry.counterparty = original.counterparty;
      entry.customer_email = original.customer_email;
      entry.stripe_customer_id = original.stripe_customer_id;
    }
  } else if (kind === "stripe_fee") {
    entry.counterparty = "Stripe";
  } else if (kind === "transfer") {
    entry.counterparty = "Our bank account";
  }

  const { error } = await db.from("finance_entries").insert(entry);
  // 23505: another delivery recorded it a moment ago. The database keeps one.
  if (error?.code === "23505") return false;
  if (error) throw new Error(`Recording ${txn.id} failed: ${error.message}`);
  return true;
}

async function recordById(id: string, deps: Required<Deps>): Promise<boolean> {
  return recordTransaction(await deps.stripe.balanceTransactions.retrieve(id, { expand: ["source"] }), deps);
}

/** The ledger lines an event is about. Everything else is ignored. */
function transactionsIn(event: Stripe.Event): string[] {
  const ids: (string | null)[] = [];
  switch (event.type) {
    case "charge.succeeded":
    case "charge.updated":
      ids.push(idOf(event.data.object.balance_transaction));
      break;
    case "refund.created":
    case "refund.updated":
    case "refund.failed":
      ids.push(idOf(event.data.object.balance_transaction), idOf(event.data.object.failure_balance_transaction));
      break;
    case "charge.dispute.created":
    case "charge.dispute.funds_withdrawn":
    case "charge.dispute.funds_reinstated":
    case "charge.dispute.closed":
      ids.push(...event.data.object.balance_transactions.map(idOf));
      break;
    case "payout.created":
    case "payout.paid":
    case "payout.failed":
    case "payout.canceled":
      ids.push(idOf(event.data.object.balance_transaction), idOf(event.data.object.failure_balance_transaction));
      break;
  }
  return ids.filter((id): id is string => id !== null);
}

/**
 * A webhook event whose signature has been checked. Each is handled once; if
 * handling fails nothing is marked done, so Stripe's retry finishes the job.
 */
export async function handleEvent(event: Stripe.Event, { db = createAdminSupabase(), stripe = getStripe() }: Deps = {}) {
  if (event.livemode !== true) return "test" as const;
  const { data: seen, error } = await db.from("finance_stripe_events").select("event_id").eq("event_id", event.id).maybeSingle();
  if (error) throw new Error(`Reading handled events failed: ${error.message}`);
  if (seen) return "repeat" as const;

  for (const id of transactionsIn(event)) await recordById(id, { db, stripe });

  const { error: markError } = await db.from("finance_stripe_events").insert({ event_id: event.id, type: event.type });
  if (markError && markError.code !== "23505") throw new Error(`Marking ${event.id} handled failed: ${markError.message}`);
  return "recorded" as const;
}

/**
 * Copies Stripe's own ledger into ours, adding only what is missing. With no
 * start date it is the first import of everything; the nightly job uses it to
 * catch fees that have no webhook, and anything a webhook missed.
 */
export async function importFromStripe(since: Date | null, { db = createAdminSupabase(), stripe = getStripe() }: Deps = {}) {
  let added = 0;
  let already = 0;
  const found: Txn[] = [];
  for await (const txn of stripe.balanceTransactions.list({
    limit: 100,
    expand: ["data.source"],
    ...(since ? { created: { gte: Math.floor(since.getTime() / 1000) } } : {}),
  })) {
    found.push(txn);
  }
  // Stripe lists newest first. Oldest first here, so a payment goes in before its refund.
  for (const txn of found.reverse()) {
    if (await recordTransaction(txn, { db, stripe })) added += 1;
    else already += 1;
  }
  return { added, already };
}

export interface Difference {
  id: string;
  day: string;
  problem: string;
}

/** Compares every Stripe line with ours, both ways, to the cent. Changes nothing. */
export async function checkAgainstStripe({ db = createAdminSupabase(), stripe = getStripe() }: Deps = {}) {
  type Ours = Pick<FinanceEntryRow, "id" | "stripe_balance_transaction_id" | "amount_cents" | "fee_cents" | "occurred_on" | "kind">;
  // Ours first: a payment that lands mid-check then shows as missing, never as an extra.
  const ours = new Map<string, Ours>();
  for (let after = ""; ; ) {
    const { data, error } = await db
      .from("finance_entries")
      .select("id, stripe_balance_transaction_id, amount_cents, fee_cents, occurred_on, kind")
      .eq("origin", "stripe")
      .gt("stripe_balance_transaction_id", after)
      .order("stripe_balance_transaction_id")
      .limit(1000);
    if (error) throw new Error(`Reading the ledger failed: ${error.message}`);
    if (data.length === 0) break;
    for (const row of data) ours.set(row.stripe_balance_transaction_id!, row);
    after = data.at(-1)!.stripe_balance_transaction_id!;
  }

  const differences: Difference[] = [];
  let checked = 0;
  for await (const txn of stripe.balanceTransactions.list({ limit: 100 })) {
    checked += 1;
    const day = siteDateKey(txn.created * 1000);
    const row = ours.get(txn.id);
    ours.delete(txn.id);
    const say = (problem: string) => differences.push({ id: txn.id, day, problem });
    if (!row) {
      say("In Stripe but not in our records. Use Import to add it.");
      continue;
    }
    if (row.amount_cents !== txn.amount) say(`Amount differs: Stripe has ${txn.amount} cents, we have ${row.amount_cents}.`);
    if (row.fee_cents !== txn.fee) say(`Fee differs: Stripe has ${txn.fee} cents, we have ${row.fee_cents}.`);
    if (row.occurred_on !== day) say(`Date differs: Stripe has ${day}, we have ${row.occurred_on}.`);
    if (row.kind !== kindOf(txn)) say(`Type differs: Stripe's "${txn.type}" is recorded as "${row.kind}".`);
    else if (row.kind === "unknown") say(`A kind of Stripe record we don't recognize ("${txn.type}"). It is not in any total.`);
  }
  for (const [id, row] of ours) {
    differences.push({ id, day: row.occurred_on, problem: "In our records but not in Stripe." });
  }
  return { checked, differences };
}
