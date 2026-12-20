/**
 * When a new print subscriber's first issue arrives.
 *
 * The rule (set in site-config `printSubscription`):
 *   - Subscribe on or before the cut-off day (the 15th) and you get next
 *     month's issue; after it, the issue after that.
 *   - Nobody's first issue is earlier than the launch edition (March 2027).
 *   - Issues arrive in the first week of their month.
 *
 * Dates are the newsroom's (Central time), passed in as "YYYY-MM-DD".
 * Pure functions, no I/O: tested in tests/print-first-issue.test.mjs.
 */

export interface IssueRule {
  /** Day of the month: signing up on or before it gets next month's issue. */
  cutoffDay: number;
  /** The first print edition, "YYYY-MM". */
  launchIssue: string;
}

/** "YYYY-MM" of the first issue for someone subscribing on `dateKey`. */
export function firstIssueMonth(dateKey: string, rule: IssueRule): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const ahead = d <= rule.cutoffDay ? 1 : 2;
  const index = y * 12 + (m - 1) + ahead;
  const month = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  return month < rule.launchIssue ? rule.launchIssue : month;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2027-03" → "March 2027". */
export function issueLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2027-03" → "2027-03-01", the date stored for an issue month. */
export function issueDate(month: string): string {
  return `${month}-01`;
}
