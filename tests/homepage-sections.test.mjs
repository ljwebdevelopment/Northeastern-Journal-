import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionBlockPool } from "../src/lib/content/homepage-sections.ts";

const NOW = Date.parse("2026-12-12T12:00:00Z");
const daysAgo = (n) => new Date(NOW - n * 86_400_000).toISOString();
const rules = {
  sectionMaxAgeDays: 30,
  newsOnlySections: ["local-news", "politics", "education"],
  newsOnlyTypes: ["news"],
};
const story = (slug, category, contentType, age) => ({
  slug,
  category,
  contentType,
  publishedAt: daysAgo(age),
});

const archive = [
  story("hemp", "politics", "news", 1),
  story("columnist-in-politics", "politics", "opinion", 2),
  story("a-week-at-yale", "local-news", "opinion", 129),
  story("old-local-news", "local-news", "news", 45),
  story("fresh-local-news", "local-news", "news", 3),
  story("nsu-release", "education", "press", 5),
  story("faith-essay", "faith", "opinion", 10),
  story("old-faith-essay", "faith", "opinion", 40),
];
const slugs = (category) => sectionBlockPool(archive, category, rules, NOW).map((a) => a.slug);

test("news sections keep News only", () => {
  assert.deepEqual(slugs("politics"), ["hemp"]);
  assert.deepEqual(slugs("education"), []);
});

test("stories past the age limit drop out", () => {
  assert.deepEqual(slugs("local-news"), ["fresh-local-news"]);
});

test("other sections keep any type, but still only recent stories", () => {
  assert.deepEqual(slugs("faith"), ["faith-essay"]);
});

test("the limit is exactly the configured number of days", () => {
  const edge = [story("day-30", "faith", "opinion", 30), story("day-31", "faith", "opinion", 31)];
  assert.deepEqual(sectionBlockPool(edge, "faith", rules, NOW).map((a) => a.slug), ["day-30"]);
});
