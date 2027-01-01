import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AD_PRICES, BOTH_MONTHLY_DISCOUNT, PRINT_SIZES, allAdChoices, annualSavings, priceOf, toAdChoice,
} from "../src/lib/ads/pricing.ts";
import { isRealPriceId, stripePriceId } from "../src/lib/ads/stripe-prices.ts";

// The price list as agreed, written out again so a slip in pricing.ts is caught.
const EXPECTED = [
  ["site", null, 50, 500],
  ["print", "business_card", 35, 350],
  ["print", "eighth", 60, 600],
  ["print", "quarter", 110, 1100],
  ["print", "half", 200, 2000],
  ["print", "full", 350, 3500],
  ["both", "business_card", 70, 700],
  ["both", "eighth", 95, 950],
  ["both", "quarter", 145, 1450],
  ["both", "half", 235, 2350],
  ["both", "full", 385, 3850],
];

for (const [placement, size, monthly, annual] of EXPECTED) {
  test(`${placement} ${size ?? "ad"}: $${monthly} a month, $${annual} a year`, () => {
    assert.equal(priceOf(toAdChoice(placement, size, "monthly")), monthly);
    assert.equal(priceOf(toAdChoice(placement, size, "annual")), annual);
    assert.equal(annual, monthly * 10, "annual is ten months");
    assert.equal(annualSavings(toAdChoice(placement, size, "annual")), monthly * 2, "two months free");
  });
}

test("Both costs site plus print, less the advertised discount", () => {
  for (const { id } of PRINT_SIZES) {
    assert.equal(AD_PRICES.both[id].monthly, AD_PRICES.site.monthly + AD_PRICES.print[id].monthly - BOTH_MONTHLY_DISCOUNT);
  }
});

test("22 options, each with its own Stripe price ID", () => {
  const ids = allAdChoices().map(stripePriceId);
  assert.equal(ids.length, 22);
  assert.equal(new Set(ids).size, 22);
  assert.ok(ids.every(Boolean));
  assert.equal(isRealPriceId("REPLACE_site_monthly"), false);
  assert.equal(isRealPriceId("price_1AbC2dEf"), true);
});

test("only things we sell are accepted", () => {
  assert.equal(toAdChoice("print", null, "monthly"), null);
  assert.equal(toAdChoice("print", "poster", "monthly"), null);
  assert.equal(toAdChoice("billboard", "full", "monthly"), null);
  assert.equal(toAdChoice("site", null, "weekly"), null);
  // A stray size on a site ad is dropped, so it can't change the price.
  assert.deepEqual(toAdChoice("site", "full", "monthly"), { placement: "site", printSize: null, billing: "monthly" });
});

test("the right page of the mockup is filled exactly", () => {
  const area = (id) => { const s = PRINT_SIZES.find((x) => x.id === id); return s.cols * s.rows; };
  assert.equal(area("full"), 16);
  assert.equal(area("half") + area("quarter") + area("eighth") + 2 * area("business_card"), 16);
});
