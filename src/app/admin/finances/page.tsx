import Link from "next/link";
import { MonthChart } from "@/components/admin/finances/month-chart";
import { RangePicker } from "@/components/admin/finances/range-picker";
import { panel } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { formatCalendarDay } from "@/lib/dates";
import { SOURCE_LABEL, type Source } from "@/lib/finances/labels";
import { formatCents } from "@/lib/finances/money";
import { financeDb, getCategories } from "@/lib/finances/queries";
import { todayKey } from "@/lib/print/today";
import { rangeQuery, readRange, type DateRange } from "@/lib/finances/range";
import { summarize } from "@/lib/finances/summary";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;

function describeRange(range: DateRange): string {
  if (range.from && range.to) return `${formatCalendarDay(range.from)} to ${formatCalendarDay(range.to)}`;
  if (range.from) return `Since ${formatCalendarDay(range.from)}`;
  if (range.to) return `Up to ${formatCalendarDay(range.to)}`;
  return "All time";
}

function Card({ label, cents, note, strong }: { label: string; cents: number; note?: string; strong?: boolean }) {
  const loss = strong && cents < 0;
  return (
    <div className={cn("rounded-xl border bg-surface p-4", strong ? "border-brand sm:col-span-2 lg:col-span-1" : "border-border")}>
      <dt className="text-sm font-semibold text-muted">{loss ? "Profit (a loss)" : label}</dt>
      <dd className={cn("mt-1 font-serif text-2xl font-bold tabular-nums", loss && "text-brand")}>{formatCents(cents)}</dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  );
}

function Split({ title, rows, empty }: { title: string; rows: { key: string; label: string; cents: number; href: string }[]; empty: string }) {
  const most = Math.max(1, ...rows.map((r) => r.cents));
  return (
    <section className={panel}>
      <h2 className="font-serif text-xl font-bold">{title}</h2>
      {rows.length === 0 && <p className="mt-4 text-sm text-muted">{empty}</p>}
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.key} className="text-sm">
            <div className="flex justify-between gap-4">
              <Link href={r.href} className="hover:text-brand hover:underline">{r.label}</Link>
              <span className="font-semibold tabular-nums">{formatCents(r.cents)}</span>
            </div>
            <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-surface-muted">
              <div className="h-2 rounded-full bg-[#257de0] dark:bg-[#338ced]" style={{ width: `${(Math.max(r.cents, 0) / most) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function FinancesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  await requireAdmin("/admin/finances");
  const today = todayKey();
  const range = readRange(await searchParams, today);
  const db = await financeDb();

  // Anything due since last night's job. Safe to repeat: each can exist only once.
  const { error: dueError } = await db.rpc("post_recurring_expenses");
  const { data, error } = await db.rpc("finance_totals", { from_day: range.from, to_day: range.to });
  if (error || !data) {
    console.error("[finances] totals:", error?.message);
    return <p role="alert" className={panel}>The finance records couldn&apos;t be loaded. If this page is new, database migration 0036 still needs to be run.</p>;
  }
  const categories = await getCategories(db);
  // Renewals Stripe couldn't collect. No money moved, so they aren't in any total.
  let failedQuery = db.from("donation_payments").select("amount_cents").eq("status", "failed").eq("livemode", true);
  if (range.from) failedQuery = failedQuery.gte("failed_on", range.from);
  if (range.to) failedQuery = failedQuery.lte("failed_on", range.to);
  const { data: failed, error: failedError } = await failedQuery;
  const s = summarize(data, range, today);
  const query = rangeQuery(range);

  const sources = (Object.keys(SOURCE_LABEL) as Source[]).map((key) => ({
    key, label: SOURCE_LABEL[key], cents: s.bySource[key], href: `/admin/finances/transactions?${query}&kind=income&group=source:${key}`,
  }));
  const spending = categories
    .map((c) => ({ key: c.id, label: c.name, cents: s.byCategory.get(c.id) ?? 0, href: `/admin/finances/transactions?${query}&kind=expense&group=category:${c.id}` }))
    .filter((c) => c.cents !== 0)
    .sort((a, b) => b.cents - a.cents);

  return (
    <div className="space-y-8">
      <div>
        <RangePicker path="/admin/finances" range={range} />
        <p className="mt-3 text-sm text-muted">
          <strong className="text-foreground">{describeRange(range)}</strong>, Central Time. Money counts on the day it is paid,
          so an annual payment counts in full that day.
        </p>
      </div>

      {dueError && <p role="alert" className="text-sm text-brand">Repeating expenses couldn&apos;t be updated just now, so a recent one may be missing. Reload to try again.</p>}
      {s.unknown > 0 && (
        <p role="alert" className={cn(panel, "text-sm")}>
          {s.unknown} Stripe {s.unknown === 1 ? "record isn't" : "records aren't"} a kind we recognize, so {s.unknown === 1 ? "it is" : "they are"} not in these totals.{" "}
          <Link href={`/admin/finances/transactions?${query}&kind=unknown`} className="font-semibold underline">Take a look</Link>.
        </p>
      )}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card label="Total income" cents={s.income} />
        <Card label="Total expenses" cents={s.expenses} />
        <Card label="Stripe fees" cents={s.fees} />
        <Card label="Refunds" cents={s.refunds} note="Chargebacks included" />
        <Card label="Profit" cents={s.profit} strong note="Income, less the other three" />
      </dl>

      <section className={panel}>
        <h2 className="font-serif text-xl font-bold">Month by month</h2>
        <div className="mt-4">
          <MonthChart key={query} months={s.months.map((m) => ({ label: monthLabel(m.month), income: m.income, expenses: m.expenses, profit: m.profit }))} />
        </div>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">Show as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-right tabular-nums">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 text-left">Month</th>
                  {["Income", "Refunds", "Stripe fees", "Expenses", "Profit"].map((h) => <th key={h} scope="col" className="py-2 pl-4">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {s.months.map((m) => (
                  <tr key={m.month} className="border-b border-border">
                    <th scope="row" className="whitespace-nowrap py-2 text-left font-medium">{monthLabel(m.month)}</th>
                    {[m.income, m.refunds, m.fees, m.expenses, m.profit].map((v, i) => <td key={i} className="py-2 pl-4">{formatCents(v)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <p className="mt-2 text-xs text-muted">Profit also subtracts refunds and Stripe fees, which the table shows.</p>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-serif text-xl font-bold">Donations</h2>
          <Link href="/admin/donors" className="text-sm font-semibold text-accent hover:underline">See donors →</Link>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["One time", s.bySource.donation_one_time],
            ["Monthly", s.bySource.donation_monthly],
            ["Stripe fees", s.donations.fees],
            ["Refunds", s.donations.refunds],
            ["Left after fees and refunds", s.donations.profit],
          ].map(([label, cents]) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{formatCents(Number(cents))}</dd>
            </div>
          ))}
          <div>
            <dt className="text-muted">Failed renewals</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {failedError ? "Unavailable" : failed.length}
              {failed && failed.length > 0 && <span className="text-sm font-normal text-muted"> ({formatCents(failed.reduce((sum, r) => sum + r.amount_cents, 0))} not received)</span>}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted">Already part of the totals above. Failed renewals are never counted as income; one that is paid later moves to Monthly.</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Split title="Income by source" rows={sources} empty="" />
        <Split title="Expenses by category" rows={spending} empty="No expenses in these dates." />
      </div>

      {s.transfers !== 0 && (
        <p className="text-sm text-muted">Stripe sent {formatCents(s.transfers)} to our bank in these dates. That is money already counted above, so it isn&apos;t income.</p>
      )}
    </div>
  );
}
