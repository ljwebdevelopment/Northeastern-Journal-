import "server-only";

import { emailLayout, emailButton, escapeEmailHtml, EMAIL_COLORS } from "./templates";

/**
 * The print subscription's "you're subscribed" email. Sent once per new
 * subscriber by the Stripe webhook (see lib/print/subscribers.ts).
 */
export interface PrintWelcome {
  name: string;
  /** e.g. "March 2027" */
  firstIssueLabel: string;
  /** e.g. "the first week of March 2027" */
  arrival: string;
  /** Mailing address lines as the reader entered them. */
  addressLines: string[];
  /** Opens Stripe's page to update the address or card, or cancel. */
  manageUrl: string;
  priceYearly: number;
  sundayLetter: boolean;
}

export function printWelcomeEmail(p: PrintWelcome) {
  const { INK, MUTED, BRAND, PAPER } = EMAIL_COLORS;
  const firstName = p.name.trim().split(/\s+/)[0] || "there";
  const para = (html: string) =>
    `<p style="margin:0 0 14px 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${INK};">${html}</p>`;
  const address = p.addressLines.map(escapeEmailHtml).join("<br />");

  const body = `
    <h1 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:${INK};">
      You're subscribed to the print edition
    </h1>
    ${para(`Thank you, ${escapeEmailHtml(firstName)}. Your subscription funds independent local reporting in northeastern Oklahoma.`)}
    ${para(`<strong>Your first issue is the ${escapeEmailHtml(p.firstIssueLabel)} edition.</strong> It should arrive in ${escapeEmailHtml(p.arrival)}, and a new issue follows every month after that.`)}
    <p style="margin:0 0 6px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:${MUTED};">We'll mail it to</p>
    <p style="margin:0 0 18px 0;padding:12px 16px;border-left:3px solid ${BRAND};background:${PAPER};font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:${INK};">${address}</p>
    ${para(`Is something wrong with the address? Fix it any time with the button below, where you can also update your card or cancel. Your subscription renews automatically at $${p.priceYearly} a year, and you'll get a reminder before it does.`)}
    ${emailButton(p.manageUrl, "Manage your subscription")}
    ${p.sundayLetter ? para("You're also signed up for the Sunday Letter, our free weekly email. Every issue has a one-click unsubscribe link.") : ""}
    ${para("Questions? Just reply to this email.")}`;

  return {
    subject: `You're subscribed: your first issue is the ${p.firstIssueLabel} edition`,
    html: emailLayout({
      preheader: `Your first print issue should arrive in ${p.arrival}.`,
      body,
      footerNote:
        "You're receiving this because you bought a print subscription. Stripe sends your payment receipts.",
    }),
    text: [
      "You're subscribed to the Northeastern Journal print edition.",
      "",
      "Your subscription funds independent local reporting in northeastern Oklahoma.",
      "",
      `Your first issue is the ${p.firstIssueLabel} edition. It should arrive in ${p.arrival}, and a new issue follows every month.`,
      "",
      "We'll mail it to:",
      ...p.addressLines,
      "",
      `Update your address or card, or cancel: ${p.manageUrl}`,
      `Renews automatically at $${p.priceYearly} a year; you'll get a reminder first.`,
      ...(p.sundayLetter ? ["", "You're also signed up for the Sunday Letter, our free weekly email."] : []),
      "",
      "Questions? Just reply to this email.",
    ].join("\n"),
  };
}
