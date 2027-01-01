import { test } from "node:test";
import assert from "node:assert/strict";
import { allAdChoices, priceOf, toAdChoice } from "../src/lib/ads/pricing.ts";
import { stripePriceId } from "../src/lib/ads/stripe-prices.ts";
import {
  AdOrderError, dropExpiredCheckout, finishOrder, markPaymentFailed, purgeUnfinishedOrders, recordAdCheckout, startOrder, syncAdSubscription,
} from "../src/lib/ads/orders.ts";
import { isAdsCheckoutOpen, missingAdsSetup } from "../src/lib/ads/config.ts";
import { fakeAdStore } from "./helpers/fake-ad-store.mjs";
import { jpeg, pdf, png } from "./helpers/ad-files.mjs";

const details = { businessName: "A Shop", contactName: "Pat Lee", email: "pat@shop.com", phone: null, websiteUrl: "https://shop.com/" };
const TAG = "advertising";

/** Stripe, holding the 22 prices exactly as listed unless told otherwise. */
function fakeStripe({ wrongAmount = false, subscription = {} } = {}) {
  const prices = new Map(
    allAdChoices().map((c) => [
      stripePriceId(c),
      {
        active: true, currency: "usd", unit_amount: priceOf(c) * 100 + (wrongAmount ? 1 : 0),
        recurring: { interval: c.billing === "monthly" ? "month" : "year", interval_count: 1 },
      },
    ])
  );
  const sessions = [];
  return {
    sessions,
    prices: { retrieve: async (id) => prices.get(id) },
    subscriptions: {
      retrieve: async (id) => ({
        id, customer: "cus_1", status: "active", cancel_at_period_end: false, cancel_at: null,
        items: { data: [{ current_period_end: 1830000000 }] }, metadata: {}, ...subscription,
      }),
    },
    checkout: { sessions: { create: async (params, options) => { sessions.push({ params, options }); return { url: "https://checkout.test/1" }; } } },
  };
}

const session = (orderId, extra = {}) => ({
  metadata: { product: TAG, order_id: orderId }, subscription: "sub_1", payment_status: "paid",
  created: 1800000000, amount_total: 5000, ...extra,
});

async function startedSite(store) {
  const order = await startOrder(toAdChoice("site", null, "monthly"), details, { site: "image/png", print: null }, store.db);
  return { order, path: store.rows[0].site_image_path };
}

test("checkout is closed by default", () => {
  assert.equal(isAdsCheckoutOpen(), false);
  assert.ok(missingAdsSetup().some((m) => m.startsWith("ADS_CHECKOUT_ENABLED")));
});

for (const choice of allAdChoices()) {
  test(`order → checkout → paid: ${choice.placement} ${choice.printSize ?? ""} ${choice.billing}`, async () => {
    const store = fakeAdStore();
    const stripe = fakeStripe();
    const wantsSite = choice.placement !== "print";
    const wantsPrint = choice.placement !== "site";
    const order = await startOrder(choice, details, { site: wantsSite ? "image/jpeg" : null, print: wantsPrint ? "application/pdf" : null }, store.db);
    assert.equal(order.uploads.length, Number(wantsSite) + Number(wantsPrint));
    const [row] = store.rows;
    if (wantsSite) store.files.set(row.site_image_path, jpeg(300, 250));
    if (wantsPrint) store.files.set(row.print_image_path, pdf());

    assert.equal(await finishOrder(order.orderId, order.token, { db: store.db, stripe }), "https://checkout.test/1");
    const { params } = stripe.sessions[0];
    assert.equal(params.mode, "subscription");
    assert.deepEqual(params.line_items, [{ price: stripePriceId(choice), quantity: 1 }]);
    assert.equal(row.amount_cents, priceOf(choice) * 100);
    assert.equal(row.payment_status, "unpaid");

    await recordAdCheckout(session(order.orderId, { amount_total: row.amount_cents }), { db: store.db, stripe });
    assert.equal(row.payment_status, "paid");
    assert.equal(row.review_status, "pending_review");
    assert.equal(row.stripe_subscription_id, "sub_1");
  });
}

test("Both can use one image for site and print", async () => {
  const store = fakeAdStore();
  const order = await startOrder(toAdChoice("both", "half", "annual"), details, { site: "image/png", print: "site" }, store.db);
  assert.equal(order.uploads.length, 1);
  assert.equal(store.rows[0].print_image_path, store.rows[0].site_image_path);
});

test("the wrong token gets nothing", async () => {
  const store = fakeAdStore();
  const { order } = await startedSite(store);
  await assert.rejects(finishOrder(order.orderId, crypto.randomUUID(), { db: store.db, stripe: fakeStripe() }), /couldn't find/);
});

test("a missing, disguised or broken upload is refused and deleted", async () => {
  const bad = { missing: null, "a PDF named .png": pdf(), "a JPG named .png": jpeg(300, 250), "a script": new TextEncoder().encode("<script>"), "a cut-off PNG": png(300, 250).slice(0, 12) };
  for (const [name, bytes] of Object.entries(bad)) {
    const store = fakeAdStore();
    const stripe = fakeStripe();
    const { order, path } = await startedSite(store);
    if (bytes) store.files.set(path, bytes);
    await assert.rejects(finishOrder(order.orderId, order.token, { db: store.db, stripe }), AdOrderError, name);
    assert.equal(stripe.sessions.length, 0, name);
    assert.equal(store.rows.length, 0, name);
    assert.equal(store.files.size, 0, name);
  }
});

test("a Stripe price that disagrees with the price list is never sold", async () => {
  const store = fakeAdStore();
  const stripe = fakeStripe({ wrongAmount: true });
  const { order, path } = await startedSite(store);
  store.files.set(path, png(300, 250));
  await assert.rejects(finishOrder(order.orderId, order.token, { db: store.db, stripe }), /doesn't match/);
  assert.equal(stripe.sessions.length, 0);
});

test("webhook: repeats and late events don't undo a payment or a review", async () => {
  const store = fakeAdStore();
  const stripe = fakeStripe();
  const { order } = await startedSite(store);
  const [row] = store.rows;
  await recordAdCheckout(session(order.orderId, { payment_status: "unpaid" }), { db: store.db, stripe });
  assert.equal(row.payment_status, "processing");
  await recordAdCheckout(session(order.orderId), { db: store.db, stripe });
  row.review_status = "approved";
  await recordAdCheckout(session(order.orderId), { db: store.db, stripe });
  await recordAdCheckout(session(order.orderId, { payment_status: "unpaid" }), { db: store.db, stripe });
  await markPaymentFailed(session(order.orderId), store.db);
  await dropExpiredCheckout(session(order.orderId), store.db);
  assert.equal(row.payment_status, "paid");
  assert.equal(row.review_status, "approved");
  assert.equal(store.rows.length, 1);
});

test("webhook: print subscription events are left alone", async () => {
  const store = fakeAdStore();
  const { order } = await startedSite(store);
  const metadata = { product: "print_subscription", order_id: order.orderId };
  await recordAdCheckout(session(order.orderId, { metadata }), { db: store.db, stripe: fakeStripe() });
  await dropExpiredCheckout(session(order.orderId, { metadata }), store.db);
  await syncAdSubscription({ id: "sub_1", metadata }, { db: store.db, stripe: fakeStripe({ subscription: { status: "canceled" } }) });
  assert.equal(store.rows[0].payment_status, "unpaid");
  assert.equal(store.rows[0].subscription_status, undefined);
});

test("webhook: a paid order we can't find fails loudly, so Stripe retries", async () => {
  await assert.rejects(recordAdCheckout(session(crypto.randomUUID()), { db: fakeAdStore().db, stripe: fakeStripe() }), /not in the database/);
});

test("webhook: cancellations are recorded", async () => {
  const store = fakeAdStore();
  const { order } = await startedSite(store);
  await syncAdSubscription(
    { id: "sub_1", metadata: { product: TAG, order_id: order.orderId } },
    { db: store.db, stripe: fakeStripe({ subscription: { status: "canceled" } }) }
  );
  assert.equal(store.rows[0].subscription_status, "canceled");
});

test("unpaid orders are deleted: on expiry, and by the daily clean-up after a week", async () => {
  const store = fakeAdStore();
  const first = await startedSite(store);
  store.files.set(first.path, png(300, 250));
  await dropExpiredCheckout(session(first.order.orderId), store.db);
  assert.equal(store.rows.length + store.files.size, 0);

  await startedSite(store);
  const day = 24 * 60 * 60 * 1000;
  assert.equal(await purgeUnfinishedOrders(store.db, Date.now() + 6 * day), 0);
  assert.equal(await purgeUnfinishedOrders(store.db, Date.now() + 8 * day), 1);
  assert.equal(store.rows.length, 0);
});
