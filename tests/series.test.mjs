import { test } from "node:test";
import assert from "node:assert/strict";
import {
  liveSeries,
  neighbours,
  nextPart,
  parsePart,
  partConflicts,
  partLabel,
  partsOf,
  seriesProgress,
} from "../src/lib/content/series.ts";

const article = (slug, id, part, day = 1) => ({
  slug,
  image: "/x.jpg",
  imageAlt: "",
  publishedAt: `2026-01-${String(day).padStart(2, "0")}T12:00:00Z`,
  series: id && { id, part },
});
const series = (id, extra = {}) => ({ id, slug: id, title: id, status: "ongoing", ...extra });

test("parts run in number order; a shared number falls back to publish date", () => {
  const all = [article("c", "s", 3), article("a2", "s", 1, 9), article("a1", "s", 1, 2), article("x", "other", 1), article("y")];
  assert.deepEqual(partsOf("s", all).map((a) => a.slug), ["a1", "a2", "c"]);
});

test("a series with nothing published is not live; the latest activity leads", () => {
  const live = liveSeries(
    [series("empty"), series("old"), series("new")],
    [article("a", "old", 1, 1), article("b", "new", 1, 5)]
  );
  assert.deepEqual(live.map((s) => s.slug), ["new", "old"]);
});

test("the total shows only when planned, and never less than the part", () => {
  assert.equal(partLabel(1), "Part 1");
  assert.equal(partLabel(1, null), "Part 1");
  assert.equal(partLabel(1, 8), "Part 1 of 8");
  assert.equal(partLabel(9, 8), "Part 9");
});

test("neighbours skip missing numbers and stop at the ends", () => {
  const parts = [article("a", "s", 1), article("c", "s", 3), article("d", "s", 4)];
  assert.equal(neighbours(parts[0], parts).previous, undefined);
  assert.equal(neighbours(parts[0], parts).next.slug, "c");
  assert.equal(neighbours(parts[2], parts).next, undefined);
});

test("the next number counts drafts, but not the article being edited", () => {
  const used = [
    { seriesId: "s", part: 1, articleId: "a", title: "A" },
    { seriesId: "s", part: 4, articleId: "b", title: "B" },
    { seriesId: "t", part: 9, articleId: "c", title: "C" },
  ];
  assert.equal(nextPart("s", used), 5);
  assert.equal(nextPart("s", used, "b"), 2);
  assert.equal(nextPart("new", used), 1);
  assert.equal(partConflicts("s", 4, used, "a")[0].title, "B");
  assert.deepEqual(partConflicts("s", 4, used, "b"), []);
});

test("part numbers are whole numbers from 1 to 999", () => {
  assert.equal(parsePart(" 12 "), 12);
  for (const bad of ["", "0", "-1", "1.5", "1000", "one"]) assert.equal(parsePart(bad), null);
});

test("progress counts numbers, not articles", () => {
  const parts = [article("a", "s", 1), article("b", "s", 1), article("c", "s", 2)];
  assert.equal(seriesProgress({ ...series("s"), parts }), "2 parts published · Ongoing");
  assert.equal(
    seriesProgress({ ...series("s", { plannedParts: 8, status: "complete" }), parts }),
    "2 of 8 parts published · Complete"
  );
});
