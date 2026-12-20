/**
 * The article HTML cleaner.
 *
 * Article bodies are stored as HTML. Only signed-in newsroom users can write
 * them, but "trusted author" is not a security model: a compromised or
 * careless account should not be able to inject script into every reader's
 * browser. So everything is run through `sanitizeArticleHtml` on the way into
 * the database, with a strict allowlist of the tags TipTap can actually
 * produce.
 *
 * Built on the maintained `sanitize-html` library (a real HTML parser) rather
 * than hand-written regular expressions, which are easy to slip past. Kept
 * out of `lib/richtext.ts` because that file is also used by admin client
 * components, and the parser belongs on the server.
 */
import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = [
  "p", "br", "hr",
  "h2", "h3", "h4",
  "strong", "b", "em", "i", "u", "s", "sub", "sup", "code",
  "ul", "ol", "li",
  "blockquote", "pre",
  "a", "img", "figure", "figcaption",
  "table", "thead", "tbody", "tr", "th", "td",
];

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "width", "height", "loading"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  // Plus site-relative links ("/about") and in-page anchors ("#notes").
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  // Elements whose *contents* are dropped too, not just their tags.
  nonTextTags: [
    "script", "style", "textarea", "option", "noscript",
    "iframe", "object", "embed", "form", "title", "template", "svg", "math",
  ],
  // Anything else outside the allowlist loses its tags but keeps its text.
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => {
      // External links never get a handle on the page that opened them.
      if (/^https?:\/\//i.test(attribs.href ?? "") && !attribs.rel) {
        return { tagName, attribs: { ...attribs, rel: "noopener noreferrer" } };
      }
      return { tagName, attribs };
    },
  },
};

/**
 * Strips every tag and attribute outside the allowlist, drops dangerous URL
 * schemes (javascript:, data:, ...), and adds `rel="noopener noreferrer"` to
 * external links.
 */
export function sanitizeArticleHtml(input: string): string {
  if (!input) return "";
  return sanitizeHtml(input, OPTIONS).trim();
}
