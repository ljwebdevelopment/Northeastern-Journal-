import { test } from "node:test";
import assert from "node:assert/strict";
import { welcomeEmail, newsletterIssueEmail } from "../src/lib/email/templates.ts";
import { siteConfig } from "../src/lib/site-config.ts";

const UNSUB = "https://www.northeasternjournal.com/api/newsletter/unsubscribe?token=abc123";

// US anti-spam law (CAN-SPAM) needs a postal address and a working
// unsubscribe link in every commercial email.
test("welcome email carries the postal address and the unsubscribe link", () => {
  const mail = welcomeEmail(UNSUB);
  assert.ok(mail.html.includes(siteConfig.mailingAddress.replace(/&/g, "&amp;")));
  assert.ok(mail.html.includes(`href="${UNSUB}"`));
  assert.ok(mail.text.includes(UNSUB));
});

test("the Sunday Letter carries the postal address and the unsubscribe link", () => {
  const mail = newsletterIssueEmail(
    {
      issueNumber: 11,
      title: "The Sunday Letter",
      intro: "Hello.",
      summary: "This week",
      sentAt: "2026-12-20T14:00:00Z",
      lead: null,
      latest: [],
      trending: [],
    },
    UNSUB
  );
  assert.ok(mail.html.includes(siteConfig.mailingAddress.replace(/&/g, "&amp;")));
  assert.ok(mail.html.includes(UNSUB));
  assert.match(mail.html, /Issue No\. 11/);
});

test("the mailing address is a real street address, not the old placeholder", () => {
  assert.doesNotMatch(siteConfig.mailingAddress, /Northeastern Oklahoma, USA/);
  assert.match(siteConfig.mailingAddress, /\d+ .+, [A-Z]{2} \d{5}/);
});
