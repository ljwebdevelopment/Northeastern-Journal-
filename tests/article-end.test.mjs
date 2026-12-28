import { test } from "node:test";
import assert from "node:assert/strict";
import { pickKeepReading, tagsWithoutBylines } from "../src/lib/content/article-end.ts";

const piece = (slug, authorSlug, day, tags = [], extra = {}) => ({
  slug, authorSlug, tags, publishedAt: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`, ...extra,
});
const slugs = (list) => list.map((a) => a.slug);

test("tags: the one repeating a byline is hidden, the rest keep their order", () => {
  const tags = ["douglas-vandergraph", "prayer", "faith"];
  assert.deepEqual(tagsWithoutBylines(tags, ["Douglas Vandergraph"]), ["prayer", "faith"]);
  assert.deepEqual(tagsWithoutBylines(tags, ["douglas-vandergraph"]), ["prayer", "faith"]);
  assert.deepEqual(tagsWithoutBylines(["jose-o-neil", "jose"], ["José O Neil"]), ["jose"]);
  assert.deepEqual(tagsWithoutBylines(tags, ["", undefined]), tags);
  assert.equal(tags.length, 3, "the article's own tags are left alone");
});

test("keep reading: shared tags, then same author, then most recent", () => {
  const current = piece("current", "doug", 10, ["prayer", "faith"]);
  const all = [
    current,
    piece("newest", "someone", 20),
    piece("older-by-doug", "doug", 2),
    piece("one-tag", "someone", 3, ["faith"]),
    piece("two-tags", "someone", 1, ["faith", "prayer"]),
    piece("second-newest", "someone", 19),
  ];
  assert.deepEqual(slugs(pickKeepReading(current, all, 9)), [
    "two-tags", "one-tag", "older-by-doug", "newest", "second-newest",
  ]);
  assert.deepEqual(slugs(pickKeepReading(current, all)), ["two-tags", "one-tag", "older-by-doug"]);
});

test("keep reading: a byline tag is not a shared topic", () => {
  const current = piece("current", "doug-v", 10, ["doug-v", "prayer"]);
  const all = [current, piece("by-doug", "doug-v", 9, ["doug-v"]), piece("on-topic", "x", 1, ["prayer"])];
  assert.deepEqual(slugs(pickKeepReading(current, all)), ["on-topic", "by-doug"]);
});

test("keep reading: co-authors count, guests never match each other, may be empty", () => {
  const current = piece("current", "a", 10, [], { coAuthorSlugs: ["b"] });
  const all = [piece("new", "z", 20), piece("by-b", "b", 1)];
  assert.deepEqual(slugs(pickKeepReading(current, all)), ["by-b", "new"]);

  const guest = piece("guest", "", 10, [], { guest: { name: "G" } });
  const others = [piece("old-guest", "", 1, [], { guest: { name: "H" } }), piece("new", "z", 20)];
  assert.deepEqual(slugs(pickKeepReading(guest, others)), ["new", "old-guest"]);

  assert.deepEqual(pickKeepReading(current, [current]), []);
});
