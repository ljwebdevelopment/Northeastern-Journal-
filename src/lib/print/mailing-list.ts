/**
 * Who gets a copy of a given month's issue.
 *
 * Pure, no I/O: tested in tests/print-mailing-list.test.mjs, and shared by
 * /admin/print-subscribers and its CSV export so the count on screen and the
 * rows in the file always agree.
 */

export interface MailingRow {
  status: string;
  first_issue: string; // "YYYY-MM-DD", first of the month
  cancel_at_period_end: boolean;
  current_period_end: string | null; // ISO timestamp
}

/** Stripe statuses that still get the paper. `past_due` is a failed renewal Stripe is retrying. */
const RECEIVING = new Set(["active", "trialing", "past_due"]);

/** Does this subscriber get the issue for `month` ("YYYY-MM")? */
export function getsIssue(row: MailingRow, month: string): boolean {
  if (!RECEIVING.has(row.status)) return false;
  // Not started yet.
  if (row.first_issue.slice(0, 7) > month) return false;
  // Cancelled: they keep getting issues until their paid year ends.
  if (row.cancel_at_period_end && row.current_period_end) {
    if (row.current_period_end.slice(0, 7) < month) return false;
  }
  return true;
}

/** "YYYY-MM" of the issue after `month`. */
export function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
