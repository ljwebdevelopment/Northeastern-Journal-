import "server-only";

import { formatCalendarDay } from "@/lib/dates";
import { formatCents } from "@/lib/finances/money";
import { siteConfig } from "@/lib/site-config";
import { emailButton, emailLayout, escapeEmailHtml, EMAIL_COLORS } from "./templates";

export interface DonationReceipt {
  name: string;
  amountCents: number;
  /** "YYYY-MM-DD", Central Time. */
  day: string;
  /** Opens Stripe's page to change the card or cancel. Monthly donations only. */
  manageUrl: string | null;
}

/** The receipt for one donation payment. Sent by the Stripe webhook (lib/donations/records.ts). */
export function donationReceiptEmail(d: DonationReceipt) {
  const { INK, MUTED, BRAND, PAPER } = EMAIL_COLORS;
  const firstName = d.name.trim().split(/\s+/)[0] || "there";
  const amount = formatCents(d.amountCents);
  const date = formatCalendarDay(d.day);
  const kind = d.manageUrl ? "Monthly donation" : "One-time donation";
  const para = (html: string, color: string = INK) =>
    `<p style="margin:0 0 14px 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${color};">${html}</p>`;
  const thanks = "Your donation helps pay for local reporting in northeastern Oklahoma.";

  return {
    subject: `Your donation receipt: ${amount}`,
    html: emailLayout({
      preheader: `${amount} on ${date}. Thank you.`,
      body: `
    <h1 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:${INK};">Thank you for supporting the Journal</h1>
    ${para(`Thank you, ${escapeEmailHtml(firstName)}. ${thanks}`)}
    <p style="margin:0 0 18px 0;padding:12px 16px;border-left:3px solid ${BRAND};background:${PAPER};font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:${INK};"><strong>Amount:</strong> ${amount}<br /><strong>Date:</strong> ${date}<br /><strong>Type:</strong> ${kind}</p>
    ${d.manageUrl ? para("This repeats every month until you cancel. Use the button below to change your card or cancel anytime.") + emailButton(d.manageUrl, "Manage or cancel") : ""}
    ${para(siteConfig.donationTaxNote, MUTED)}
    ${para("Questions? Just reply to this email.")}`,
      footerNote: "You're receiving this because you made a donation. It doesn't sign you up for anything.",
    }),
    text: [
      `Thank you, ${firstName}. ${thanks}`,
      "",
      `Amount: ${amount}`,
      `Date: ${date}`,
      `Type: ${kind}`,
      "",
      ...(d.manageUrl ? ["This repeats every month until you cancel.", `Manage or cancel: ${d.manageUrl}`, ""] : []),
      siteConfig.donationTaxNote,
      "",
      "Questions? Just reply to this email.",
    ].join("\n"),
  };
}
