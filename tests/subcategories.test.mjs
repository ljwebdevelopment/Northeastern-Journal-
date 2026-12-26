import { test } from "node:test";
import assert from "node:assert/strict";
import { liveSubcategories } from "../src/lib/content/subcategories.ts";

const all = [
  { slug: "weather", name: "Weather", category: "local-news" },
  { slug: "events", name: "Events", category: "local-news" },
  { slug: "events", name: "Events", category: "culture" },
];
const story = (category, slug) => ({ category, subcategory: slug && { slug, name: slug } });

test("nothing shows while no published story has a subcategory", () => {
  assert.deepEqual(liveSubcategories([story("local-news")], all), []);
});

test("a subcategory appears with its first story and goes with its last", () => {
  const first = story("local-news", "weather");
  assert.deepEqual(liveSubcategories([first], all), [all[0]]);
  assert.deepEqual(liveSubcategories([], all), []);
});

test("the same slug in another section stays hidden, and order is kept", () => {
  const live = liveSubcategories([story("culture", "events"), story("local-news", "weather")], all);
  assert.deepEqual(live, [all[0], all[2]]);
});
