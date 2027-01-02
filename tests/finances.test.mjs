import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "../src/lib/csv.ts";
import { isStripeFee, readEntry } from "../src/lib/finances/entries.ts";
import { formatCents, parseCents, plainCents } from "../src/lib/finances/money.ts";
import { isDay, monthsBetween, readRange } from "../src/lib/finances/range.ts";
import { summarize } from "../src/lib/finances/summary.ts";

test("dollars become whole cents, exactly", () => {
  const good = { "0.01": 1, "1.15": 115, "19.99": 1999, "4.35": 435, "1,450.50": 145050, "$20": 2000, "20.5": 2050, "1000000.07": 100000007 };
  for (const [text, cents] of Object.entries(good)) assert.equal(parseCents(text), cents, text);
  for (const bad of ["", "0", "0.00", "-5", "1.234", "1,45", "12,34.00", "1e3", "abc", "5 5", ".5", "99999999999"]) assert.equal(parseCents(bad), null, bad);
  // Every cent from $0.01 to $500.00 survives the round trip.
  for (let c = 1; c <= 50000; c++) assert.equal(parseCents(plainCents(c)), c);
});

test("money reads clearly, losses included", () => {
  assert.equal(formatCents(145050), "$1,450.50");
  assert.equal(formatCents(-7), "−$0.07");
  assert.equal(plainCents(-145050), "-1450.50");
});

test("date ranges, on a year boundary too", () => {
  const at = (range, today = "2028-02-29", more = {}) => { const r = readRange({ range, ...more }, today); return [r.from, r.to]; };
  assert.deepEqual(at(undefined), ["2028-02-01", "2028-02-29"]);
  assert.deepEqual(at("last-month", "2027-01-05"), ["2026-12-01", "2026-12-31"]);
  assert.deepEqual(at("last-month", "2028-03-31"), ["2028-02-01", "2028-02-29"]);
  assert.deepEqual(at("this-year"), ["2028-01-01", "2028-12-31"]);
  assert.deepEqual(at("all"), [null, null]);
  assert.deepEqual(at("custom", undefined, { from: "2027-05-09", to: "2027-05-01" }), ["2027-05-01", "2027-05-09"]);
  assert.deepEqual(at("custom", undefined, { from: "2027-02-30", to: "x" }), [null, null]);
  assert.equal(isDay("2027-02-29"), false);
  assert.deepEqual(monthsBetween("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
});

const form = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); return f; };
const CAT = "11111111-1111-4111-8111-111111111111";

test("hand-entered forms are checked", () => {
  const expense = { date: "2027-03-01", amount: "812.45", counterparty: "A Printer", method: "check", category: CAT };
  const ok = readEntry(form(expense), "expense", "2027-03-02");
  assert.equal(ok.value.amount_cents, -81245);
  for (const change of [{ date: "2027-03-03" }, { amount: "0" }, { counterparty: " " }, { method: "stripe" }, { category: "x" }, { receipt_path: "../x.pdf" }]) {
    assert.equal(readEntry(form({ ...expense, ...change }), "expense", "2027-03-02").ok, false, JSON.stringify(change));
  }
  const income = { date: "2027-03-01", amount: "60", counterparty: "A Shop", method: "cash", source: "print_ad" };
  assert.equal(readEntry(form(income), "income", "2027-03-02").value.amount_cents, 6000);
  // The Finances form can't record an ad: that's the Advertising page's job.
  assert.equal(readEntry(form(income), "income", "2027-03-02", ["sponsorship"]).ok, false);
});

test("Stripe's fees can't be typed in as an expense", () => {
  assert.ok(isStripeFee("Stripe", ""));
  assert.ok(isStripeFee(" stripe, inc.", "March"));
  assert.ok(isStripeFee("Bank", "Stripe processing fees"));
  assert.ok(!isStripeFee("Pinstripe Printing", "Posters"));
});

test("profit = income - refunds - fees - expenses; transfers and unknowns stay out", () => {
  const row = (month, kind, amount, fee = 0, more = {}) => ({ month, kind, amount, fee, entries: 1, source: null, category_id: null, ...more });
  const s = summarize(
    [
      row("2027-01", "income", 10000, 320, { source: "print_subscription" }),
      row("2027-01", "refund", -10000, 0, { source: "print_subscription" }),
      row("2027-03", "income", 6000, 0, { source: "print_ad" }),
      row("2027-03", "chargeback", -3500, 1500),
      row("2027-03", "stripe_fee", -70),
      row("2027-03", "expense", -81245, 0, { category_id: CAT }),
      row("2027-03", "transfer", -9680, 25),
      row("2027-03", "unknown", 999999, 5),
    ],
    readRange({ range: "this-year" }, "2027-04-10"),
    "2027-04-10"
  );
  assert.deepEqual([s.income, s.refunds, s.fees, s.expenses, s.profit], [16000, 13500, 1915, 81245, -80660]);
  assert.deepEqual(s.months.map((m) => m.month), ["2027-01", "2027-02", "2027-03", "2027-04"]);
  assert.equal(s.months.reduce((t, m) => t + m.profit, 0), s.profit);
  assert.equal(Object.values(s.bySource).reduce((a, b) => a + b), s.income);
  assert.equal(s.byCategory.get(CAT), s.expenses);
  assert.deepEqual([s.transfers, s.unknown], [9680, 1]);
});

test("CSV keeps negative amounts as numbers and defuses formulas", () => {
  assert.equal(csvCell("-20.00"), '"-20.00"');
  assert.equal(csvCell("=1+1"), '"\'=1+1"');
  assert.equal(csvCell("-1+cmd"), '"\'-1+cmd"');
  assert.equal(csvCell('a "b"'), '"a ""b"""');
});
