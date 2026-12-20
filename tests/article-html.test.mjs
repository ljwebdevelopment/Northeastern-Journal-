import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeArticleHtml } from "../src/lib/article-html.ts";

test("keeps the formatting TipTap produces", () => {
  const html =
    '<h2>Head</h2><p>A <strong>bold</strong> and <em>soft</em> <a href="/about">link</a>.</p>' +
    "<ul><li>one</li></ul><blockquote><p>q</p></blockquote>";
  assert.equal(sanitizeArticleHtml(html), html);
});

test("removes scripts, styles and frames together with their contents", () => {
  const out = sanitizeArticleHtml(
    '<p>ok</p><script>alert(1)</script><style>p{}</style><iframe src="https://x"></iframe>'
  );
  assert.equal(out, "<p>ok</p>");
});

test("drops event handlers and unknown attributes", () => {
  const out = sanitizeArticleHtml('<p onclick="x()" class="c">t</p><img src="/a.jpg" onerror="x()" alt="a">');
  assert.equal(out, '<p>t</p><img src="/a.jpg" alt="a" />');
});

test("drops dangerous link schemes, however they are disguised", () => {
  for (const href of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java&#09;script:alert(1)",
    "javascript&#58;alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
  ]) {
    const out = sanitizeArticleHtml(`<a href="${href}">x</a>`);
    assert.ok(!/href=/.test(out), `${href} -> ${out}`);
  }
  assert.ok(!/src=/.test(sanitizeArticleHtml('<img src="data:image/svg+xml,<svg onload=x>">')));
});

test("tags outside the allowlist go but their text stays", () => {
  assert.equal(sanitizeArticleHtml("<p><span>kept</span> <font>too</font></p>"), "<p>kept too</p>");
});

test("survives broken and nested markup used to sneak script in", () => {
  for (const html of [
    "<scr<script>ipt>alert(1)</script>",
    "<<script>script>alert(1)<</script>/script>",
    '<svg><script>alert(1)</script></svg>',
    '<img src=x onerror=alert(1)//',
    '<a href="/ok" title="x" onmouseover="alert(1)">t</a>',
    "<p>a</p><!--<script>alert(1)</script>-->",
  ]) {
    const out = sanitizeArticleHtml(html);
    assert.ok(!/<script|onerror|onmouseover|onload/i.test(out), `${html} -> ${out}`);
  }
});

test("external links get rel=noopener; internal links don't", () => {
  assert.equal(
    sanitizeArticleHtml('<a href="https://example.com">x</a>'),
    '<a href="https://example.com" rel="noopener noreferrer">x</a>'
  );
  assert.equal(sanitizeArticleHtml('<a href="/news">x</a>'), '<a href="/news">x</a>');
});

test("cleaning twice gives the same result (no &amp;amp; build-up on re-save)", () => {
  const html = '<p><a href="https://a.test/?x=1&amp;y=2">l</a> &amp; "q" <img src="/i.jpg" alt="&quot;A&quot;"></p>';
  const once = sanitizeArticleHtml(html);
  assert.equal(sanitizeArticleHtml(once), once);
  assert.match(once, /x=1&amp;y=2/);
});

test("empty input", () => {
  assert.equal(sanitizeArticleHtml(""), "");
});
