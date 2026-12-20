import "server-only";

import { showViewCount } from "@/lib/engagement";
import { emailConfig } from "./resend";
import { siteConfig } from "@/lib/site-config";
import { cdnImage } from "@/lib/image-cdn";
import { formatDate, formatMonthDay, formatWeekdayDate } from "@/lib/dates";

/**
 * Hand-written email HTML.
 *
 * Deliberately plain: tables, inline styles, no external CSS, no web fonts,
 * no images beyond the article's own. That is what survives Gmail, Outlook,
 * and Apple Mail intact. The palette matches the site's masthead red so the
 * emails feel like the paper without importing its stylesheet.
 */

const BRAND = "#8b1e1e";
const INK = "#1e1e1e";
const MUTED = "#666666";
const PAPER = "#faf8f5";
const BORDER = "#e6ddd2";

/**
 * The Sunday Letter is dressed as an American Sunday paper: newsprint instead
 * of white, ink-black type, square corners, heavy and double rules, and the
 * name in blackletter. Web fonts don't survive mail clients, so the
 * blackletter nameplate is a picture (public/email/sunday-nameplate.png) with
 * the name as styled alt text for clients that block images.
 */
const NEWSPRINT = "#f6f2e9";
const NEWSPRINT_DARK = "#e7e0d1";
const NEWS_INK = "#161412";
const NEWS_RULE = "#cfc5b2";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

interface LayoutOptions {
  preheader: string;
  body: string;
  /**
   * "sunday" swaps the masthead and the paper for the Sunday-paper dress;
   * the body supplies its own folio line. Every other email keeps the
   * standard layout.
   */
  variant?: "standard" | "sunday";
  /** Omitted for transactional mail (confirmation), required for broadcasts. */
  unsubscribeUrl?: string;
  /** Footer line for transactional mail; defaults to the signup wording. */
  footerNote?: string;
}

/**
 * The preferences page for whoever this message is addressed to.
 *
 * Both links are keyed by the same token, so rather than thread a second URL
 * through every template this reads it back off the unsubscribe link. Falls
 * back to the bare page — which explains that it needs a link from an email —
 * if the URL ever arrives without one.
 */
function preferencesUrlFrom(unsubscribeUrl: string): string {
  const token = /[?&]token=([^&]+)/.exec(unsubscribeUrl)?.[1];
  return token
    ? `${emailConfig.siteUrl}/newsletter/preferences?token=${token}`
    : `${emailConfig.siteUrl}/newsletter/preferences`;
}

/** The Sunday Letter's masthead: the blackletter nameplate over the motto. */
const sundayMasthead = () => `
          <tr><td style="height:5px;background:${NEWS_INK};font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td style="padding:26px 32px 0 32px;text-align:center;">
              <a href="${emailConfig.siteUrl}" style="text-decoration:none;">
                <img src="${emailConfig.siteUrl}/email/sunday-nameplate.png" width="536" height="63"
                     alt="Northeastern Journal"
                     style="display:block;width:100%;max-width:536px;height:auto;margin:0 auto;border:0;font-family:Georgia,'Times New Roman',serif;font-size:34px;font-weight:700;color:${NEWS_INK};text-align:center;" />
              </a>
              <div style="margin-top:10px;font-family:Georgia,'Times New Roman',serif;font-size:14px;font-style:italic;color:${MUTED};">
                &ldquo;Independent News for Northeastern Oklahoma&rdquo;
              </div>
            </td>
          </tr>`;

const standardMasthead = () => `
          <tr><td style="height:4px;background:${BRAND};"></td></tr>

          <tr>
            <td style="padding:28px 32px 8px 32px;text-align:center;">
              <a href="${emailConfig.siteUrl}" style="text-decoration:none;">
                <span style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;color:${INK};letter-spacing:-0.01em;">
                  Northeastern <span style="color:${BRAND};">Journal</span>
                </span>
              </a>
              <div style="margin-top:6px;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:${MUTED};">
                Independent News for Northeastern Oklahoma
              </div>
            </td>
          </tr>

          <tr><td style="padding:0 32px;"><div style="border-top:1px solid ${BORDER};margin:20px 0 0 0;"></div></td></tr>`;

function layout({ preheader, body, unsubscribeUrl, variant = "standard", footerNote }: LayoutOptions): string {
  const sunday = variant === "sunday";
  const outer = sunday ? NEWSPRINT_DARK : PAPER;
  const paper = sunday ? NEWSPRINT : "#ffffff";
  const rule = sunday ? NEWS_RULE : BORDER;
  const card = sunday
    ? `max-width:600px;background:${paper};border:1px solid ${rule};`
    : `max-width:600px;background:${paper};border:1px solid ${rule};border-radius:12px;overflow:hidden;`;
  const footerBg = sunday ? paper : PAPER;
  const footerRule = sunday ? `3px double ${NEWS_INK}` : `1px solid ${BORDER}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<title>${escapeHtml(siteConfig.name)}</title>
</head>
<body style="margin:0;padding:0;background:${outer};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${outer};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${card}">
${sunday ? sundayMasthead() : standardMasthead()}

          <tr><td style="padding:${sunday ? "18px" : "24px"} 32px 32px 32px;">${body}</td></tr>

          <tr>
            <td style="padding:20px 32px 28px 32px;background:${footerBg};border-top:${footerRule};font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:${MUTED};text-align:center;">
              <p style="margin:0 0 8px 0;">
                <a href="${emailConfig.siteUrl}" style="color:${MUTED};">northeasternjournal.com</a>
              </p>
              <p style="margin:0 0 8px 0;">${escapeHtml(emailConfig.mailingAddress)}</p>
              ${
                unsubscribeUrl
                  ? `<p style="margin:0;">
                       You're receiving this because you subscribed to the Northeastern Journal newsletter.<br />
                       <a href="${preferencesUrlFrom(unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">Email preferences</a>
                       &nbsp;·&nbsp;
                       <a href="${unsubscribeUrl}" style="color:${BRAND};text-decoration:underline;">Unsubscribe</a>
                       &nbsp;·&nbsp;
                       <a href="${emailConfig.siteUrl}/privacy" style="color:${MUTED};">Privacy</a>
                     </p>`
                  : `<p style="margin:0;">${escapeHtml(footerNote ?? "This is a one-time message about your subscription request.")}</p>`
              }
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const button = (href: string, label: string) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr>
      <td style="border-radius:999px;background:${BRAND};">
        <a href="${href}"
           style="display:inline-block;padding:13px 30px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
          ${escapeHtml(label)}
        </a>
      </td>
    </tr>
  </table>`;

// ---------------------------------------------------------------------------
// Double opt-in confirmation
// ---------------------------------------------------------------------------

export function confirmSubscriptionEmail(confirmUrl: string) {
  const body = `
    <h1 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:${INK};">
      Confirm your subscription
    </h1>
    <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${INK};">
      Tap the button below to start receiving the Northeastern Journal newsletter.
      We won't send you anything until you do.
    </p>
    ${button(confirmUrl, "Confirm Subscription")}
    <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${MUTED};">
      If the button doesn't work, copy this link into your browser:<br />
      <a href="${confirmUrl}" style="color:${BRAND};word-break:break-all;">${confirmUrl}</a>
    </p>
    <p style="margin:20px 0 0 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${MUTED};">
      Didn't sign up? Ignore this email and nothing will happen — the request expires on its own.
    </p>`;

  return {
    subject: "Confirm your Northeastern Journal subscription",
    html: layout({ preheader: "One tap to confirm your subscription.", body }),
    text: `Confirm your Northeastern Journal subscription:\n\n${confirmUrl}\n\nDidn't sign up? Ignore this email.`,
  };
}

// ---------------------------------------------------------------------------
// Welcome (sent after confirmation)
// ---------------------------------------------------------------------------

export function welcomeEmail(unsubscribeUrl: string) {
  const body = `
    <h1 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:${INK};">
      You're subscribed
    </h1>
    <p style="margin:0 0 14px 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${INK};">
      Thanks for reading. You'll get our reporting from across northeastern
      Oklahoma — local government, schools, culture, and the community voices
      that don't make it into the wire copy.
    </p>
    <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${INK};">
      We send when there's something worth your time, and never sell or share
      your address.
    </p>
    ${button(emailConfig.siteUrl, "Read the Journal")}`;

  return {
    subject: "Welcome to the Northeastern Journal",
    html: layout({ preheader: "You're on the list. Here's what to expect.", body, unsubscribeUrl }),
    text: `You're subscribed to the Northeastern Journal.\n\nRead: ${emailConfig.siteUrl}\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

// ---------------------------------------------------------------------------
// New article announcement
// ---------------------------------------------------------------------------

export interface ArticleAnnouncement {
  title: string;
  excerpt: string;
  url: string;
  imageUrl?: string | null;
  imageAlt?: string;
  authorName?: string | null;
  publishedAt: string;
  categoryName?: string | null;
  readingMinutes?: number;
}

export function articleAnnouncementEmail(
  article: ArticleAnnouncement,
  unsubscribeUrl: string
) {
  const date = formatDate(article.publishedAt);

  const byline = [
    article.authorName ? `By ${escapeHtml(article.authorName)}` : null,
    date,
    article.readingMinutes ? `${article.readingMinutes} min read` : null,
  ]
    .filter(Boolean)
    .join(" &nbsp;·&nbsp; ");

  // Sized for the width it is displayed at rather than shipped at full
  // resolution: mail clients prefetch these per-recipient, so the original
  // was being pulled out of Supabase Storage once per subscriber.
  const image = article.imageUrl
    ? `<a href="${article.url}" style="display:block;">
         <img src="${cdnImage(article.imageUrl, 1080)}" alt="${escapeHtml(article.imageAlt ?? "")}"
              width="536"
              style="display:block;width:100%;max-width:536px;height:auto;border-radius:8px;border:0;margin:0 0 22px 0;" />
       </a>`
    : "";

  const kicker = article.categoryName
    ? `<div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:${BRAND};margin:0 0 10px 0;">
         ${escapeHtml(article.categoryName)}
       </div>`
    : "";

  const body = `
    ${kicker}
    ${image}
    <h1 style="margin:0 0 10px 0;font-family:Georgia,serif;font-size:27px;line-height:1.22;color:${INK};">
      <a href="${article.url}" style="color:${INK};text-decoration:none;">${escapeHtml(article.title)}</a>
    </h1>
    <div style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${MUTED};margin:0 0 18px 0;">
      ${byline}
    </div>
    <p style="margin:0;font-family:Georgia,serif;font-size:16px;line-height:1.7;color:${INK};">
      ${escapeHtml(article.excerpt)}
    </p>
    ${button(article.url, "Read Article")}`;

  return {
    subject: article.title,
    html: layout({ preheader: article.excerpt.slice(0, 140), body, unsubscribeUrl }),
    text: `${article.title}\n\n${article.excerpt}\n\nRead: ${article.url}\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}

// ---------------------------------------------------------------------------
// Weekly issue — the Sunday Letter
// ---------------------------------------------------------------------------

/**
 * The recurring newsletter: an editor's note, one lead story, the week's new
 * reporting, and what readers are actually reading.
 *
 * Structurally this is three stacked sections separated by ruled headings. Each
 * one degrades to nothing if the editor selected no articles for it, so a
 * lead-only issue still renders as a finished piece of mail rather than a page
 * of empty headings.
 */

export interface NewsletterItemView {
  title: string;
  excerpt: string;
  url: string;
  imageUrl?: string | null;
  imageAlt?: string;
  categoryName?: string | null;
  authorName?: string | null;
  publishedAt: string;
  readingMinutes?: number | null;
  viewCount?: number | null;
}

export interface NewsletterIssueView {
  issueNumber: number;
  title: string;
  /** Editor's note. Blank lines split paragraphs. */
  intro: string;
  /** Preheader text and archive blurb. */
  summary: string;
  sentAt: string;
  lead: NewsletterItemView | null;
  latest: NewsletterItemView[];
  trending: NewsletterItemView[];
}

const longDate = formatWeekdayDate;

const shortDate = formatMonthDay;

/**
 * The heading that opens each section, as a Sunday paper opens its pages: a
 * heavy double rule over the name in bold small caps.
 */
const sectionHeading = (label: string) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:34px 0 18px 0;">
    <tr>
      <td style="border-top:5px double ${NEWS_INK};padding-top:9px;font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${NEWS_INK};">
        ${escapeHtml(label)}
      </td>
    </tr>
  </table>`;

/** A square ink-black button: newsprint has no rounded corners. */
const sundayButton = (href: string, label: string) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px 0;">
    <tr>
      <td style="background:${NEWS_INK};">
        <a href="${href}"
           style="display:inline-block;padding:12px 24px;font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${NEWSPRINT};text-decoration:none;">
          ${escapeHtml(label)} &rsaquo;
        </a>
      </td>
    </tr>
  </table>`;

/**
 * One story in the "new this week" list: thumbnail left, text right.
 *
 * The image cell is dropped entirely when there's no image rather than left
 * empty — Outlook renders an empty fixed-width cell as a visible gap.
 */
function listItem(item: NewsletterItemView, isLast: boolean): string {
  const meta = [
    item.categoryName ? escapeHtml(item.categoryName) : null,
    shortDate(item.publishedAt),
    item.readingMinutes ? `${item.readingMinutes} min` : null,
  ]
    .filter(Boolean)
    .join(" &nbsp;·&nbsp; ");

  const thumb = item.imageUrl
    ? `<td width="104" valign="top" style="width:104px;padding-right:16px;">
         <a href="${item.url}" style="display:block;">
           <img src="${cdnImage(item.imageUrl, 256)}" alt="${escapeHtml(item.imageAlt ?? "")}" width="104" height="78"
                style="display:block;width:104px;height:78px;object-fit:cover;border:0;" />
         </a>
       </td>`
    : "";

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="${isLast ? "" : `border-bottom:1px solid ${NEWS_RULE};`}">
      <tr>
        <td style="padding:16px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              ${thumb}
              <td valign="top">
                <div style="font-family:Helvetica,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:${BRAND};margin:0 0 6px 0;">
                  ${meta}
                </div>
                <a href="${item.url}"
                   style="font-family:Georgia,serif;font-size:18px;line-height:1.28;font-weight:700;color:${NEWS_INK};text-decoration:none;">
                  ${escapeHtml(item.title)}
                </a>
                <div style="margin:7px 0 0 0;font-family:Georgia,serif;font-size:14px;line-height:1.55;color:${MUTED};">
                  ${escapeHtml(truncate(item.excerpt, 130))}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;
}

/** A ranked trending row: oversized numeral, headline, read count. */
function trendingItem(item: NewsletterItemView, rank: number, isLast: boolean): string {
  const reads =
    item.viewCount && showViewCount(item.viewCount)
      ? `<div style="margin:5px 0 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${MUTED};">
           ${item.viewCount.toLocaleString()} reads
         </div>`
      : "";

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="${isLast ? "" : `border-bottom:1px solid ${NEWS_RULE};`}">
      <tr>
        <td width="44" valign="top" style="width:44px;padding:15px 0;font-family:Georgia,serif;font-size:32px;font-weight:700;line-height:1;color:${BRAND};">
          ${rank}
        </td>
        <td valign="top" style="padding:15px 0;">
          <a href="${item.url}"
             style="font-family:Georgia,serif;font-size:17px;line-height:1.32;font-weight:700;color:${NEWS_INK};text-decoration:none;">
            ${escapeHtml(item.title)}
          </a>
          ${reads}
        </td>
      </tr>
    </table>`;
}

function truncate(value: string, max: number): string {
  const clean = value.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

/**
 * Plain-text paragraphs from the editor's note. The first opens with a drop
 * cap in masthead red, floated, as a newspaper column begins; clients that
 * ignore floats (Outlook) show a large first letter inline instead.
 */
const introParagraphs = (intro: string) =>
  intro
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => {
      const html = (text: string) => escapeHtml(text).replace(/\n/g, "<br />");
      const [first, ...rest] = Array.from(p);
      const text =
        i === 0
          ? `<span style="float:left;font-family:Georgia,serif;font-size:58px;line-height:48px;font-weight:700;color:${BRAND};padding:4px 8px 0 0;">${html(
              first
            )}</span>${html(rest.join(""))}`
          : html(p);
      return `<p style="margin:0 0 14px 0;font-family:Georgia,serif;font-size:17px;line-height:1.7;color:${NEWS_INK};">${text}</p>`;
    })
    .join("");

export function newsletterIssueEmail(
  issue: NewsletterIssueView,
  unsubscribeUrl: string
) {
  // --- Folio line: the edition, the date and the issue, between rules ------
  const folioCell = "font-family:Helvetica,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:" + NEWS_INK + ";padding:7px 0;";
  const dateline = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="border-top:3px double ${NEWS_INK};border-bottom:3px double ${NEWS_INK};margin:0 0 8px 0;">
      <tr>
        <td width="30%" align="left" style="${folioCell}">The Sunday Letter</td>
        <td width="40%" align="center" style="${folioCell}">${longDate(issue.sentAt)}</td>
        <td width="30%" align="right" style="${folioCell}">Issue No. ${issue.issueNumber}</td>
      </tr>
    </table>`;

  // --- Editor's note --------------------------------------------------------
  const note = issue.intro.trim()
    ? `${sectionHeading("From the Editor")}<div style="padding:0 0 4px 0;">${introParagraphs(issue.intro)}</div>`
    : "";

  // --- Lead story -----------------------------------------------------------
  const lead = issue.lead
    ? (() => {
        const item = issue.lead!;
        const byline = [
          item.authorName ? `By ${escapeHtml(item.authorName)}` : null,
          shortDate(item.publishedAt),
          item.readingMinutes ? `${item.readingMinutes} min read` : null,
        ]
          .filter(Boolean)
          .join(" &nbsp;·&nbsp; ");

        const image = item.imageUrl
          ? `<a href="${item.url}" style="display:block;">
               <img src="${cdnImage(item.imageUrl, 1080)}" alt="${escapeHtml(item.imageAlt ?? "")}" width="536"
                    style="display:block;width:100%;max-width:536px;height:auto;border:0;margin:16px 0 0 0;" />
             </a>`
          : "";

        // Headline first, then the picture, as on a printed front page.
        return `
          ${sectionHeading("Page One")}
          ${
            item.categoryName
              ? `<div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND};margin:0 0 8px 0;">${escapeHtml(
                  item.categoryName
                )}</div>`
              : ""
          }
          <h2 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:34px;line-height:1.08;font-weight:700;letter-spacing:-0.01em;color:${NEWS_INK};">
            <a href="${item.url}" style="color:${NEWS_INK};text-decoration:none;">${escapeHtml(item.title)}</a>
          </h2>
          <div style="font-family:Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${MUTED};">
            ${byline}
          </div>
          ${image}
          <p style="margin:16px 0 0 0;font-family:Georgia,serif;font-size:17px;line-height:1.7;color:${NEWS_INK};">
            ${escapeHtml(item.excerpt)}
          </p>
          ${sundayButton(item.url, "Continue Reading")}`;
      })()
    : "";

  // --- New this week --------------------------------------------------------
  const latest = issue.latest.length
    ? sectionHeading("Inside This Week") +
      issue.latest
        .map((item, i) => listItem(item, i === issue.latest.length - 1))
        .join("")
    : "";

  // --- Trending -------------------------------------------------------------
  const trending = issue.trending.length
    ? sectionHeading("Most Read") +
      issue.trending
        .map((item, i) => trendingItem(item, i + 1, i === issue.trending.length - 1))
        .join("")
    : "";

  // --- Sign-off -------------------------------------------------------------
  const signoff = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:34px 0 0 0;">
      <tr>
        <td style="border-top:1px solid ${NEWS_RULE};padding-top:20px;font-family:Georgia,serif;font-size:14px;line-height:1.65;font-style:italic;color:${MUTED};text-align:center;">
          <div style="margin:0 0 12px 0;font-family:Georgia,serif;font-style:normal;font-size:13px;font-weight:700;letter-spacing:0.2em;color:${NEWS_INK};">&mdash; 30 &mdash;</div>
          Thanks for reading the Sunday edition of the Northeastern Journal.<br />
          Know someone who'd want this?
          <a href="${emailConfig.siteUrl}/newsletter" style="color:${BRAND};text-decoration:underline;">Forward it along.</a>
        </td>
      </tr>
    </table>`;

  const body = `${dateline}${note}${lead}${latest}${trending}${signoff}`;

  // --- Plain-text alternative ----------------------------------------------
  const textLines = [
    `THE SUNDAY LETTER — ISSUE NO. ${issue.issueNumber}`,
    longDate(issue.sentAt),
    "",
    issue.intro.trim(),
    "",
  ];

  if (issue.lead) {
    textLines.push("PAGE ONE", "", issue.lead.title, issue.lead.excerpt, issue.lead.url, "");
  }
  if (issue.latest.length) {
    textLines.push("INSIDE THIS WEEK", "");
    for (const item of issue.latest) textLines.push(`• ${item.title}`, `  ${item.url}`);
    textLines.push("");
  }
  if (issue.trending.length) {
    textLines.push("MOST READ", "");
    issue.trending.forEach((item, i) => {
      textLines.push(`${i + 1}. ${item.title}`, `   ${item.url}`);
    });
    textLines.push("");
  }
  textLines.push(`Unsubscribe: ${unsubscribeUrl}`);

  return {
    subject: issue.title,
    html: layout({
      preheader: issue.summary || truncate(issue.intro, 140),
      body,
      unsubscribeUrl,
      variant: "sunday",
    }),
    text: textLines.join("\n"),
  };
}

// Shared with print-templates.ts.
export const emailLayout = layout;
export const emailButton = button;
export const escapeEmailHtml = escapeHtml;
export const EMAIL_COLORS = { BRAND, INK, MUTED, PAPER } as const;
