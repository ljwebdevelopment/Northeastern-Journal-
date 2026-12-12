import { test } from "node:test";
import assert from "node:assert/strict";
import { contributorWork } from "../src/lib/content/contributor-work.ts";

const piece = (slug, authorSlug, day, contentType = "opinion", coAuthorSlugs) => ({
  slug, authorSlug, coAuthorSlugs, contentType, publishedAt: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
});

test("contributor work: newest piece per contributor, no co-founders, staff or press", () => {
  const articles = [
    piece("staff-news", "northeastern-journal-staff", 12, "news"),
    piece("cheryl", "cheryl-leeds", 10),
    piece("release", "northeastern-state-university", 9, "press"),
    piece("doug-new", "douglas-vandergraph", 7),
    piece("luke", "luke-johnson", 6),
    piece("doug-old", "douglas-vandergraph", 5),
    piece("cowritten", "emerson-taylor", 4, "opinion", ["luke-johnson"]),
    piece("emerson", "emerson-taylor", 3),
    piece("gleb", "gleb-tsipursky", 2),
    piece("fourth", "someone-else", 1),
  ];
  assert.deepEqual(contributorWork(articles, 4).map((a) => a.slug), ["doug-new", "emerson", "gleb", "fourth"]);
  assert.deepEqual(contributorWork(articles, 2).map((a) => a.slug), ["doug-new", "emerson"]);
  assert.deepEqual(contributorWork([piece("cheryl", "cheryl-leeds", 1)], 4), []);
});
