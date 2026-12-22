import { test } from "node:test";
import assert from "node:assert/strict";
import { guestFromRow, parseGuestUrl } from "../src/lib/content/guest.ts";
import { contributorWork } from "../src/lib/content/contributor-work.ts";
import { articleJsonLd } from "../src/lib/jsonld.ts";

test("guest link: only http and https are accepted", () => {
  assert.equal(parseGuestUrl(" https://example.com/a?b=1 "), "https://example.com/a?b=1");
  assert.equal(parseGuestUrl("http://example.com"), "http://example.com/");
  for (const bad of ["", null, "example.com", "ftp://example.com", "javascript:alert(1)", "mailto:a@b.c", "//example.com", "https://", "https://a b.com", "javascript:alert('https://x.com')"]) {
    assert.equal(parseGuestUrl(bad), null, String(bad));
  }
});

test("guest from a row: needs a name, and drops blanks and unsafe links", () => {
  assert.equal(guestFromRow({}), undefined);
  assert.equal(guestFromRow({ guest_name: "  ", guest_url: "https://x.com" }), undefined);
  assert.deepEqual(guestFromRow({ guest_name: "Harvey Schachter", guest_url: "javascript:1", guest_credit: " " }), {
    name: "Harvey Schachter", url: undefined, credit: undefined,
  });
});

const article = {
  slug: "a", title: "A", excerpt: "", image: "/x.jpg", tags: [], category: "opinion",
  contentType: "opinion", publishedAt: "2026-12-01T12:00:00Z", authorSlug: "",
};
const staff = { slug: "luke-johnson", name: "Luke H. Johnson" };

test("structured data names the guest, never a staff profile", () => {
  assert.deepEqual(articleJsonLd({ ...article, guest: { name: "G" } }, [staff]).author, { "@type": "Person", name: "G" });
  assert.deepEqual(articleJsonLd({ ...article, guest: { name: "G", url: "https://g.com/" } }, []).author, {
    "@type": "Person", name: "G", url: "https://g.com/",
  });
  const normal = articleJsonLd({ ...article, authorSlug: staff.slug }, [staff]).author;
  assert.equal(normal.name, staff.name);
  assert.match(normal.url, /\/author\/luke-johnson$/);
});

test("guest pieces are not shown as contributors' work", () => {
  assert.deepEqual(contributorWork([{ ...article, guest: { name: "G" } }], 4), []);
});
