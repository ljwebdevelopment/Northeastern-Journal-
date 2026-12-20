import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contentTypeLabel,
  deriveContentType,
  isPartnerContent,
  readerLabel,
  resolveContentType,
} from "../src/lib/content/content-type.ts";

test("press-release bylines are labelled with their organization", () => {
  const d = deriveContentType({
    categorySlug: "education",
    authorRole: "Press Releases",
    authorName: "Northeastern State University",
  });
  assert.equal(d.type, "press");
  assert.equal(contentTypeLabel(d.type, d.source), "From Northeastern State University");
});

test("opinion-family sections are Opinion, whoever writes them", () => {
  for (const slug of ["opinion", "editorial", "personal-essay", "reflections", "memoir", "faith"]) {
    assert.equal(deriveContentType({ categorySlug: slug, authorRole: "Newsroom" }).type, "opinion", slug);
  }
});

test("columnist bylines default to Opinion in news sections", () => {
  assert.equal(
    deriveContentType({ categorySlug: "politics", authorRole: "Co-Founder & Editor" }).type,
    "opinion"
  );
  assert.equal(deriveContentType({ categorySlug: null, authorRole: "Contributor" }).type, "opinion");
});

test("newsroom reporting is News, and so is anything unknown", () => {
  assert.equal(deriveContentType({ categorySlug: "local-news", authorRole: "Newsroom" }).type, "news");
  assert.equal(deriveContentType({}).type, "news");
});

test("a stored type wins over the derived default", () => {
  const inputs = { categorySlug: "politics", authorRole: "Co-Founder & Publisher", authorName: "Luke H. Johnson" };
  assert.deepEqual(resolveContentType({ type: "news" }, inputs), { type: "news", source: undefined });
  assert.deepEqual(resolveContentType({ type: null }, inputs), { type: "opinion", source: undefined });
  assert.equal(resolveContentType({ type: "bogus" }, inputs).type, "opinion");
});

test("press source falls back to the byline, then to a generic label", () => {
  const inputs = { authorName: "Rogers State University" };
  assert.equal(resolveContentType({ type: "press", source: "" }, inputs).source, "Rogers State University");
  assert.equal(resolveContentType({ type: "press", source: "Cherokee Nation" }, inputs).source, "Cherokee Nation");
  assert.equal(contentTypeLabel("press", undefined), "Press Release");
  assert.equal(contentTypeLabel("news"), "News");
  assert.equal(contentTypeLabel("opinion"), "Opinion");
});

test("partner material reads 'From our partners', then the organization", () => {
  assert.equal(readerLabel("press", "Northeastern State University"), "From our partners · Northeastern State University");
  assert.equal(readerLabel("press", "  "), "From our partners");
  assert.equal(readerLabel("news"), "News");
  assert.equal(readerLabel("opinion"), "Opinion");
  assert.equal(isPartnerContent("press"), true);
  assert.equal(isPartnerContent("news"), false);
});
