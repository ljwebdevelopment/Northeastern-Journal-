import { test } from "node:test";
import assert from "node:assert/strict";
import { canReadStripe, checkAgainstStripe, handleEvent, importFromStripe, kindOf } from "../src/lib/finances/stripe-ledger.ts";
import { fakeAdStore } from "./helpers/fake-ad-store.mjs";
import { fakeStripeLedger } from "./helpers/fake-stripe-ledger.mjs";

const setup = () => { const stripe = fakeStripeLedger(); const store = fakeAdStore(); return { stripe, store, deps: { db: store.db, stripe } }; };
const print = { product: "print_subscription" };
const ad = (placement) => ({ product: "advertising", placement });

test("nothing talks to Stripe without a live key", () => assert.equal(canReadStripe, false));

test("a payment is recorded with its fee, net, customer and source", async () => {
  const { stripe, store, deps } = setup();
  const expected = [[print, "print_subscription"], [ad("site"), "site_ad"], [ad("print"), "print_ad"], [ad("both"), "bundle"], [{}, "other"]];
  for (const [tags, source] of expected) {
    const { charge } = stripe.pay(10000, 320, tags);
    assert.equal(await handleEvent(stripe.event("charge.succeeded", charge), deps), "recorded");
    const row = store.ledger.at(-1);
    assert.deepEqual([row.kind, row.source, row.amount_cents, row.fee_cents], ["income", source, 10000, 320]);
    assert.equal(row.stripe_charge_id, charge.id);
    assert.equal(row.customer_email, charge.billing_details.email);
  }
});

test("each event counts once, and so does a payment two events mention", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(10000, 320, print);
  const event = stripe.event("charge.succeeded", charge);
  await handleEvent(event, deps);
  assert.equal(await handleEvent(event, deps), "repeat");
  await handleEvent(stripe.event("charge.updated", charge), deps);
  await Promise.all([1, 2, 3].map((n) => handleEvent({ ...event, id: `evt_${n}` }, deps)));
  assert.equal(store.ledger.length, 1);
});

test("test payments are ignored", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(10000, 320, print);
  for (const livemode of [false, undefined]) {
    assert.equal(await handleEvent({ ...stripe.event("charge.succeeded", charge), livemode }, deps), "test");
  }
  assert.equal(store.ledger.length + store.events.length, 0);
});

test("a charge whose fee isn't known yet waits for the next event", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(10000, 320, print);
  await handleEvent(stripe.event("charge.succeeded", { ...charge, balance_transaction: null }), deps);
  assert.equal(store.ledger.length, 0);
  await handleEvent(stripe.event("charge.updated", charge), deps);
  assert.equal(store.ledger.length, 1);
});

test("refunds and chargebacks link to the payment, even if they arrive first", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(5000, 175, ad("site"));
  const refund = stripe.refund(charge, 2000);
  await handleEvent(stripe.event("refund.created", { id: "re_1", balance_transaction: refund.id }), deps);
  const dispute = stripe.dispute(charge, 3000, 1500);
  await handleEvent(stripe.event("charge.dispute.created", { id: "dp_1", balance_transactions: [dispute] }), deps);
  const [paid, back, disputed] = store.ledger;
  assert.deepEqual([paid.kind, back.kind, disputed.kind], ["income", "refund", "chargeback"]);
  assert.deepEqual([back.amount_cents, disputed.amount_cents, disputed.fee_cents], [-2000, -3000, 1500]);
  for (const row of [back, disputed]) {
    assert.equal(row.original_entry_id, paid.id);
    assert.equal(row.source, "site_ad");
  }
});

test("a failed write is not marked done, so the retry records it", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(5000, 175, print);
  const event = stripe.event("charge.succeeded", charge);
  const broken = { ...stripe, balanceTransactions: { retrieve: async () => { throw new Error("down"); } } };
  await assert.rejects(handleEvent(event, { ...deps, stripe: broken }));
  assert.equal(store.events.length, 0);
  assert.equal(await handleEvent(event, deps), "recorded");
});

test("the day is Central Time: 11:30 p.m. on March 31 is not April 1", async () => {
  const { stripe, store, deps } = setup();
  stripe.pay(10000, 320, print, { created: Date.UTC(2027, 3, 1, 4, 30) / 1000 });
  stripe.pay(10000, 320, print, { created: Date.UTC(2027, 3, 1, 5, 0) / 1000 });
  await importFromStripe(null, deps);
  assert.deepEqual(store.ledger.map((r) => r.occurred_on).sort(), ["2027-03-31", "2027-04-01"]);
});

test("import after webhooks adds only what's missing, and can be repeated", async () => {
  const { stripe, store, deps } = setup();
  const { charge } = stripe.pay(10000, 320, print);
  await handleEvent(stripe.event("charge.succeeded", charge), deps);
  stripe.refund(charge, 10000);
  stripe.txn({ type: "stripe_fee", amount: -70 });
  stripe.txn({ type: "payout", amount: -9000, source: "po_1" });
  assert.deepEqual(await importFromStripe(null, deps), { added: 3, already: 1 });
  assert.deepEqual(await importFromStripe(null, deps), { added: 0, already: 4 });
  assert.equal(store.ledger.find((r) => r.stripe_object_id === "po_1").kind, "transfer");
});

test("unfamiliar Stripe lines and other currencies are set aside, not guessed", () => {
  assert.equal(kindOf({ type: "climate_order_purchase", currency: "usd" }), "unknown");
  assert.equal(kindOf({ type: "adjustment", reporting_category: "other_adjustment", currency: "usd" }), "unknown");
  assert.equal(kindOf({ type: "charge", currency: "eur" }), "unknown");
});

test("Check against Stripe finds missing, changed and extra records", async () => {
  const { stripe, store, deps } = setup();
  for (let i = 0; i < 3; i++) stripe.pay(10000, 320, print);
  await importFromStripe(null, deps);
  assert.deepEqual(await checkAgainstStripe(deps), { checked: 3, differences: [] });

  store.ledger.find((r) => r.stripe_balance_transaction_id === "txn_001").amount_cents = 9999;
  store.ledger.find((r) => r.stripe_balance_transaction_id === "txn_002").fee_cents = 0;
  store.ledger.push({ ...store.ledger[0], id: "x", stripe_balance_transaction_id: "txn_999" });
  stripe.pay(5000, 175, print);
  const { differences } = await checkAgainstStripe(deps);
  assert.deepEqual(differences.map((d) => d.id).sort(), ["txn_001", "txn_002", "txn_004", "txn_999"]);
});

test("donations: split by kind, under the donor's own name, with refunds kept in the same place", async () => {
  const { stripe, store, deps } = setup();
  store.donations.push({ id: "d1", name: "Ada Lee", email: "ada@example.com" });
  const monthly = { product: "donation", donation_id: "d1", frequency: "monthly" };
  const { charge } = stripe.pay(1000, 59, monthly);
  await handleEvent(stripe.event("charge.succeeded", charge), deps);
  stripe.pay(2500, 103, { ...monthly, frequency: "one_time" });
  stripe.refund(charge, 1000);
  await importFromStripe(null, deps);
  await importFromStripe(null, deps);
  assert.deepEqual(
    store.ledger.map((r) => [r.kind, r.source, r.amount_cents, r.counterparty, r.customer_email]),
    [
      ["income", "donation_monthly", 1000, "Ada Lee", "ada@example.com"],
      ["income", "donation_one_time", 2500, "Ada Lee", "ada@example.com"],
      ["refund", "donation_monthly", -1000, "Ada Lee", "ada@example.com"],
    ]
  );
  assert.equal(store.ledger[0].donation_id, "d1");
});
