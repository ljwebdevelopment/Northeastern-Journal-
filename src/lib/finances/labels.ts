import type { FinanceEntryRow } from "@/lib/supabase/types";

/** Words for what the ledger stores. Plain data, usable in the browser and on the server. */

export type Kind = FinanceEntryRow["kind"];
export type Source = NonNullable<FinanceEntryRow["source"]>;
export type Method = Exclude<NonNullable<FinanceEntryRow["payment_method"]>, "stripe">;

export const KIND_LABEL: Record<Kind, string> = {
  income: "Income",
  refund: "Refund",
  chargeback: "Chargeback",
  stripe_fee: "Stripe fee",
  expense: "Expense",
  transfer: "Transfer to bank",
  unknown: "Needs a look",
};

export const SOURCE_LABEL: Record<Source, string> = {
  print_subscription: "Print subscriptions",
  site_ad: "Site ads",
  print_ad: "Print ads",
  bundle: "Site + print bundles",
  sponsorship: "Sponsorships",
  donation_one_time: "Donations, one time",
  donation_monthly: "Donations, monthly",
  other: "Other",
};

/** Ads paid by check or cash are entered on the Advertising page, so they can't be entered twice. */
export const AD_SOURCES: Source[] = ["print_ad", "site_ad", "bundle"];
export const DONATION_SOURCES: Source[] = ["donation_one_time", "donation_monthly"];
export const HAND_SOURCES: Source[] = ["sponsorship", "donation_one_time", "donation_monthly", "print_subscription", "other"];

export const METHOD_LABEL: Record<Method | "stripe", string> = {
  check: "Check",
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
  stripe: "Stripe",
};
export const HAND_METHODS: Method[] = ["check", "cash", "card", "bank_transfer", "other"];
/** Without "card": a card payment to us goes through Stripe, and is recorded from there. */
export const INCOME_METHODS: Method[] = ["check", "cash", "bank_transfer", "other"];
