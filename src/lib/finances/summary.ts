import type { FinanceTotalRow } from "@/lib/supabase/types";
import { DONATION_SOURCES, type Source } from "./labels";
import { monthsBetween, type DateRange } from "./range";

/** The numbers on the cards. Costs are positive here, so they read naturally; profit can be negative. */
export interface Totals {
  income: number;
  expenses: number;
  fees: number;
  refunds: number;
  profit: number;
}

export interface Summary extends Totals {
  months: (Totals & { month: string })[];
  bySource: Record<Source, number>;
  byCategory: Map<string, number>;
  /** Donations alone, with their own refunds and fees. Already part of the totals above. */
  donations: Totals;
  /** Sent to the bank. Shown, never counted. */
  transfers: number;
  /** Stripe movements we don't recognize. Left out of every total until someone looks. */
  unknown: number;
}

const nothing = (): Totals => ({ income: 0, expenses: 0, fees: 0, refunds: 0, profit: 0 });

function add(t: Totals, row: FinanceTotalRow) {
  if (row.kind === "income") t.income += row.amount;
  else if (row.kind === "expense") t.expenses -= row.amount;
  else if (row.kind === "refund" || row.kind === "chargeback") t.refunds -= row.amount;
  else if (row.kind === "stripe_fee") t.fees -= row.amount;
  t.fees += row.fee;
  t.profit = t.income - t.refunds - t.fees - t.expenses;
}

/** Folds the database's subtotals into the page. Whole cents in, whole cents out. */
export function summarize(rows: FinanceTotalRow[], range: DateRange, today: string): Summary {
  const total = nothing();
  const byMonth = new Map<string, Totals>();
  const bySource: Summary["bySource"] = {
    print_subscription: 0, site_ad: 0, print_ad: 0, bundle: 0, sponsorship: 0,
    donation_one_time: 0, donation_monthly: 0, other: 0,
  };
  const byCategory = new Map<string, number>();
  const donations = nothing();
  let transfers = 0;
  let unknown = 0;

  for (const row of rows) {
    if (row.kind === "unknown") {
      unknown += row.entries;
      continue;
    }
    // A bank transfer isn't income or a cost, but Stripe's charge for a fast one is a fee.
    if (row.kind === "transfer") transfers -= row.amount;
    add(total, row);
    const month = byMonth.get(row.month) ?? nothing();
    add(month, row);
    byMonth.set(row.month, month);
    if (row.source && DONATION_SOURCES.includes(row.source)) add(donations, row);
    if (row.kind === "income") bySource[row.source ?? "other"] += row.amount;
    if (row.kind === "expense" && row.category_id) {
      byCategory.set(row.category_id, (byCategory.get(row.category_id) ?? 0) - row.amount);
    }
  }

  const used = [...byMonth.keys()].sort();
  const thisMonth = today.slice(0, 7);
  const first = range.from?.slice(0, 7) ?? used[0] ?? thisMonth;
  // Don't draw months that haven't happened yet.
  const end = range.to?.slice(0, 7) ?? thisMonth;
  const last = [end < thisMonth ? end : thisMonth, used.at(-1) ?? first, first].sort().at(-1)!;
  const months = monthsBetween(first, last).map((month) => ({ month, ...(byMonth.get(month) ?? nothing()) }));

  return { ...total, months, bySource, byCategory, donations, transfers, unknown };
}
