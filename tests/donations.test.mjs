import { test } from "node:test";
import assert from "node:assert/strict";
import { donationReceiptEmail } from "../src/lib/email/donation-templates.ts";
import { isDonationsOpen, missingDonationsSetup } from "../src/lib/donations/config.ts";
import { checkDonation, readCustomAmount, summaryLine } from "../src/lib/donations/donation.ts";
import { donorsCsv, donorType } from "../src/lib/donations/donors.ts";
import { handleDonationEvent, startDonation } from "../src/lib/donations/records.ts";
import { fakeDonationStore } from "./helpers/fake-donation-store.mjs";

const input = { frequency: "one_time", amountCents: 1000, name: " Ada  Lee ", email: "Ada@Example.com", message: "", newsletter: false };

test("donations are closed unless everything is set up", () => {
  assert.equal(isDonationsOpen(), false);
  assert.ok(missingDonationsSetup()[0].includes("DONATIONS_CHECKOUT_ENABLED"));
});

test("custom amounts: $1 to $5,000, read to the cent", () => {
  for (const [text, cents] of [["1", 100], ["$12.50", 1250], ["1.15", 115], ["5,000", 500000], ["5000.00", 500000]]) assert.equal(readCustomAmount(text), cents, text);
  for (const text of ["", "0", "0.99", "5000.01", "-5", "1e3", "ten", "12.345", "NaN"]) assert.equal(readCustomAmount(text), null, text);
});

test("the summary says what will happen", () => {
  assert.equal(summaryLine("monthly", 1000), "You're giving $10 a month. Cancel anytime.");
  assert.equal(summaryLine("one_time", 1250), "You're giving $12.50 one time.");
});

test("the server checks the amount, name, email and message itself", () => {
  const good = checkDonation(input);
  assert.deepEqual(good.donation, { frequency: "one_time", amountCents: 1000, name: "Ada Lee", email: "ada@example.com", message: null, newsletter: false });
  for (const amountCents of [99, 500001, 10.5, "1000", null, NaN, Infinity]) assert.ok(checkDonation({ ...input, amountCents }).errors.amount, String(amountCents));
  assert.ok(checkDonation({ ...input, frequency: "weekly" }).errors.amount);
  assert.ok(checkDonation({ ...input, name: " " }).errors.name);
  assert.ok(checkDonation({ ...input, email: "nope" }).errors.email);
  assert.equal(checkDonation({ ...input, message: "x".repeat(500) }).ok, true);
  assert.ok(checkDonation({ ...input, message: "x".repeat(501) }).errors.message);
  assert.equal(checkDonation({ ...input, newsletter: "yes" }).donation.newsletter, false, "only a real check counts");
});

/** Starts a donation and returns what Stripe was asked for, plus event makers for it. */
async function setup(more = {}) {
  const store = fakeDonationStore();
  const receipts = [];
  const welcomes = [];
  let params;
  const sub = { id: "sub_1", status: "active", cancel_at_period_end: false, cancel_at: null };
  const stripe = {
    checkout: { sessions: { create: async (p) => { params = p; return { url: "https://pay.test" }; } } },
    subscriptions: { retrieve: async () => ({ ...sub, metadata: params.metadata }) },
  };
  const deps = {
    db: store.db, stripe,
    sendReceipt: async (r) => { receipts.push(r); return { ok: true }; },
    sendWelcome: async (to) => { welcomes.push(to); return { ok: true }; },
  };
  const { donation } = checkDonation({ ...input, ...more });
  const url = await startDonation(donation, { ip: "1.2.3.4", userAgent: "UA" }, { ...deps, livemode: true });
  let n = 0;
  const event = (type, object, day = "2027-03-01") => ({ id: `evt_${++n}`, type, livemode: true, created: Date.parse(`${day}T18:00:00Z`) / 1000, data: { object } });
  const session = (o = {}) => ({ metadata: params.metadata, mode: params.mode, payment_status: "paid", customer: "cus_1", payment_intent: "pi_1", amount_total: 1000, ...o });
  const invoice = (id, o = {}) => ({
    id, customer: "cus_1", amount_paid: 1000, amount_due: 1000, billing_reason: "subscription_cycle",
    parent: { subscription_details: { subscription: "sub_1", metadata: params.metadata } }, ...o,
  });
  return { store, receipts, welcomes, params, sub, deps, url, event, session, invoice, send: (e, d = {}) => handleDonationEvent(e, { ...deps, ...d }) };
}

test("a donation starts pending, priced by the server, with the message kept out of Stripe", async () => {
  const once = await setup({ message: "Private words", amountCents: 1234 });
  assert.equal(once.store.donations[0].status, "pending");
  assert.equal(once.store.donations[0].consent_ip, null);
  assert.equal(once.params.mode, "payment");
  assert.equal(once.params.line_items[0].price_data.unit_amount, 1234);
  assert.equal(once.params.line_items[0].price_data.recurring, undefined);
  assert.deepEqual(once.params.payment_intent_data.metadata, once.params.metadata);
  assert.ok(!JSON.stringify(once.params).includes("Private words"));

  const monthly = await setup({ frequency: "monthly" });
  assert.equal(monthly.params.mode, "subscription");
  assert.deepEqual(monthly.params.line_items[0].price_data.recurring, { interval: "month" });
  assert.equal(monthly.params.subscription_data.metadata.frequency, "monthly");
});

test("if Stripe can't be reached, nothing is kept", async () => {
  const store = fakeDonationStore();
  const stripe = { checkout: { sessions: { create: async () => { throw new Error("down"); } } } };
  await assert.rejects(startDonation(checkDonation(input).donation, { ip: "", userAgent: null }, { db: store.db, stripe, livemode: true }));
  assert.equal(store.donations.length, 0);
});

test("one time: confirmed once, one receipt, however often Stripe says so", async () => {
  const t = await setup();
  await t.send(t.event("checkout.session.completed", t.session({ payment_status: "unpaid" })));
  assert.equal(t.store.donations[0].status, "pending", "not confirmed before it's paid");
  const paid = t.event("checkout.session.completed", t.session());
  await Promise.all([t.send(paid), t.send(paid)]);
  await t.send(paid);
  assert.equal(t.store.donations[0].status, "confirmed");
  assert.equal(t.receipts.length, 1);
  assert.deepEqual([t.receipts[0].amountCents, t.receipts[0].day, t.receipts[0].manageToken], [1000, "2027-03-01", null]);
});

test("monthly: a receipt with a cancel link each month, in whatever order events arrive", async () => {
  const t = await setup({ frequency: "monthly" });
  await t.send(t.event("invoice.paid", t.invoice("in_1", { billing_reason: "subscription_create" })));
  await t.send(t.event("checkout.session.completed", t.session({ payment_intent: null, subscription: "sub_1" })));
  assert.equal(t.receipts.length, 1);
  assert.equal(t.receipts[0].manageToken, t.store.donations[0].manage_token);
  assert.equal(t.store.donations[0].subscription_status, "active");
  await t.send(t.event("invoice.paid", t.invoice("in_2"), "2027-04-01"));
  assert.deepEqual(t.receipts.map((r) => r.day), ["2027-03-01", "2027-04-01"]);
  t.sub.status = "canceled";
  await t.send(t.event("customer.subscription.updated", { id: "sub_1", status: "active", metadata: t.params.metadata }));
  assert.equal(t.store.donations[0].subscription_status, "canceled", "a late, out-of-date event doesn't bring it back");
});

test("a failed renewal is noted once, and becomes paid if the retry works", async () => {
  const t = await setup({ frequency: "monthly" });
  await t.send(t.event("invoice.payment_failed", t.invoice("in_1", { billing_reason: "subscription_create" })));
  assert.equal(t.store.donation_payments.length, 0, "a card declined at checkout isn't a renewal");
  await t.send(t.event("invoice.paid", t.invoice("in_1")));
  const failed = t.event("invoice.payment_failed", t.invoice("in_2"), "2027-04-01");
  await t.send(failed);
  await t.send({ ...failed, created: failed.created + 86400 * 3 });
  assert.equal(t.receipts.length, 1);
  assert.deepEqual([t.store.donation_payments[1].status, t.store.donation_payments[1].failed_on], ["failed", "2027-04-01"]);
  await t.send(t.event("invoice.paid", t.invoice("in_2"), "2027-04-05"));
  await t.send(failed);
  assert.deepEqual([t.store.donation_payments[1].status, t.store.donation_payments[1].paid_on], ["paid", "2027-04-05"]);
  assert.equal(t.receipts.length, 2);
});

test("a receipt that fails to send is sent by Stripe's retry", async () => {
  const t = await setup();
  const paid = t.event("checkout.session.completed", t.session());
  await assert.rejects(t.send(paid, { sendReceipt: async () => ({ ok: false, message: "down" }) }));
  await t.send(paid);
  assert.equal(t.receipts.length, 1);
});

test("an abandoned checkout is deleted, a paid one never is", async () => {
  const t = await setup();
  await t.send(t.event("checkout.session.expired", t.session({ payment_status: "unpaid" })));
  assert.equal(t.store.donations.length, 0);
  const paid = await setup();
  await paid.send(paid.event("checkout.session.completed", paid.session()));
  await paid.send(paid.event("checkout.session.expired", paid.session()));
  assert.equal(paid.store.donations.length, 1);
});

test("other products' events are left alone", async () => {
  const t = await setup();
  for (const product of ["print_subscription", "advertising", undefined]) {
    await t.send(t.event("checkout.session.completed", t.session({ metadata: { product, donation_id: t.params.metadata.donation_id } })));
    await t.send(t.event("invoice.paid", { id: "in_9", amount_paid: 5, parent: { subscription_details: { metadata: { product: product ?? "x" } } } }));
  }
  assert.equal(t.store.donations[0].status, "pending");
});

test("the newsletter: only if the box was checked, and only after paying", async () => {
  const no = await setup();
  await no.send(no.event("checkout.session.completed", no.session()));
  assert.equal(no.store.subscribers.length, 0);

  const yes = await setup({ newsletter: true });
  assert.equal(yes.store.subscribers.length, 0);
  const paid = yes.event("checkout.session.completed", yes.session());
  await yes.send(paid);
  await yes.send(paid);
  assert.deepEqual([yes.store.subscribers.length, yes.welcomes.length], [1, 1]);
  assert.deepEqual([yes.store.subscribers[0].source, yes.store.subscribers[0].consent_ip], ["donate", "1.2.3.4"]);
});

test("the receipt has the amount and date, and a cancel link only for monthly", () => {
  const base = { name: "<b>Ada</b> Lee", amountCents: 1250, day: "2027-03-01" };
  const once = donationReceiptEmail({ ...base, manageUrl: null });
  const monthly = donationReceiptEmail({ ...base, manageUrl: "https://x.test/m" });
  for (const mail of [once, monthly]) {
    for (const body of [mail.html, mail.text]) assert.ok(body.includes("$12.50") && body.includes("Mar 1, 2027"));
    assert.ok(!mail.html.includes("<b>Ada"));
  }
  assert.ok(!once.html.includes("cancel") && !once.text.includes("cancel"));
  assert.ok(monthly.html.includes("https://x.test/m") && monthly.text.includes("https://x.test/m"));
});

test("the donor list and its CSV", () => {
  assert.deepEqual(
    [{ monthly: null, ever_monthly: false }, { monthly: "active", ever_monthly: true }, { monthly: "problem", ever_monthly: true }, { monthly: "ended", ever_monthly: true }, { monthly: null, ever_monthly: true }].map(donorType),
    ["One time", "Monthly", "Monthly, payment problem", "Monthly, ended", "Monthly"]
  );
  const csv = donorsCsv([{ name: "=cmd", email: "a@b.co", total_cents: 1250, last_on: "2027-03-01", monthly: null, ever_monthly: false, messages: [{ on: "2027-03-01", text: 'Say "hi"' }] }]);
  assert.equal(csv.split("\r\n")[1], `"'=cmd","a@b.co","12.50","2027-03-01","One time","Say ""hi"""`);
});
