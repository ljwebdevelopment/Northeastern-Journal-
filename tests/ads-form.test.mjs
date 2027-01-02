import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAdDetails, normalizeWebsite } from "../src/lib/ads/details.ts";
import { MAX_AD_BYTES, fileProblem, imageWarnings, readPixelSize, sniffType, wantedPixels } from "../src/lib/ads/files.ts";
import { pickForPage } from "../src/lib/ads/rotation.ts";
import { sectionSponsor } from "../src/lib/content/section-sponsor.ts";
import { jpeg, pdf, png } from "./helpers/ad-files.mjs";

const good = { businessName: "A Shop", contactName: "Pat Lee", email: "pat@shop.test.com", phone: "", websiteUrl: "shop.com" };

test("details: phone is optional, and the website only matters for site ads", () => {
  const ok = checkAdDetails(good, { needsWebsite: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.details.websiteUrl, "https://shop.com/");
  assert.equal(ok.details.phone, null);
  assert.equal(checkAdDetails({ ...good, websiteUrl: "" }, { needsWebsite: false }).ok, true);
  assert.ok(checkAdDetails({ ...good, websiteUrl: "" }, { needsWebsite: true }).errors.websiteUrl);
});

test("details: missing and non-text values are refused", () => {
  const { errors } = checkAdDetails({ businessName: 5, email: "nope", phone: "12" }, { needsWebsite: false });
  assert.deepEqual(Object.keys(errors).sort(), ["businessName", "contactName", "email", "phone"]);
});

test("website links can't be scripts or hide a login", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://user:pw@shop.com", "localhost", "http://127.0.0.1", "not a link", ""]) {
    assert.equal(normalizeWebsite(bad), null, bad);
  }
  assert.equal(normalizeWebsite("http://shop.com/menu"), "http://shop.com/menu");
});

test("files are judged by their contents, not their name", () => {
  assert.equal(sniffType(png(300, 250)), "image/png");
  assert.equal(sniffType(jpeg(600, 500)), "image/jpeg");
  assert.equal(sniffType(pdf()), "application/pdf");
  assert.equal(sniffType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.deepEqual(readPixelSize(png(300, 250)), { width: 300, height: 250 });
  assert.deepEqual(readPixelSize(jpeg(600, 500)), { width: 600, height: 500 });
  assert.equal(readPixelSize(jpeg(600, 500).slice(0, 8)), null);
});

test("PDF is fine in print but not on the site; 20 MB is the limit", () => {
  assert.equal(fileProblem("print", { type: "application/pdf", size: 10 }), null);
  assert.match(fileProblem("site", { type: "application/pdf", size: 10 }), /JPG or PNG/);
  assert.equal(fileProblem("site", { type: "image/png", size: MAX_AD_BYTES }), null);
  assert.match(fileProblem("site", { type: "image/png", size: MAX_AD_BYTES + 1 }), /20 MB/);
  assert.ok(fileProblem("print", { type: null, size: 10 }));
});

test("warnings: small and wrong-shaped images, for every space", () => {
  for (const target of [{ kind: "site" }, ...["business_card", "eighth", "quarter", "half", "full"].map((size) => ({ kind: "print", size }))]) {
    const { width, height } = wantedPixels(target);
    assert.deepEqual(imageWarnings({ width, height }, target), []);
    assert.match(imageWarnings({ width: Math.round(width / 2), height: Math.round(height / 2) }, target).join(), /blurry/);
    assert.match(imageWarnings({ width: width * 2, height }, target).join(), /wider/);
    assert.match(imageWarnings({ width, height: height * 2 }, target).join(), /taller/);
  }
});

test("site ads share pages out, and a page keeps its ad", () => {
  assert.equal(pickForPage([], "a"), null);
  const counts = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 300; i++) counts[pickForPage(["a", "b", "c"], `story-${i}`)] += 1;
  assert.ok(Object.values(counts).every((n) => n > 60), JSON.stringify(counts));
  assert.equal(pickForPage(["a", "b"], "same"), pickForPage(["a", "b"], "same"));
});

test("section sponsors are off unless switched on with a name and a link", () => {
  const full = { sponsor_enabled: true, sponsor_name: "A Shop", sponsor_url: "https://shop.com" };
  assert.deepEqual(sectionSponsor(full), { name: "A Shop", url: "https://shop.com/" });
  assert.equal(sectionSponsor({}), null);
  assert.equal(sectionSponsor({ ...full, sponsor_enabled: false }), null);
  assert.equal(sectionSponsor({ ...full, sponsor_name: " " }), null);
  assert.equal(sectionSponsor({ ...full, sponsor_url: "javascript:alert(1)" }), null);
});
