import { siteConfig } from "@/lib/site-config";
import { siteDateKey } from "@/lib/dates";
import { firstIssueMonth } from "@/lib/print/first-issue";

/** Today's date in the newsroom's time zone, "YYYY-MM-DD". */
export function todayKey(): string {
  return siteDateKey(Date.now());
}

/** The issue ("YYYY-MM") someone subscribing today would get first. */
export function firstIssueForToday(): string {
  return firstIssueMonth(todayKey(), siteConfig.printSubscription);
}
