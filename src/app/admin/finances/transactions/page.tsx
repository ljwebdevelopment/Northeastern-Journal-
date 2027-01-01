import { Download } from "lucide-react";
import Link from "next/link";
import { RangePicker } from "@/components/admin/finances/range-picker";
import { inputClass, plainButton } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { formatCalendarDay } from "@/lib/dates";
import { KIND_LABEL, METHOD_LABEL, SOURCE_LABEL } from "@/lib/finances/labels";
import { formatCents } from "@/lib/finances/money";
import { entriesQuery, financeDb, getCategories, groupLabel, readFilters } from "@/lib/finances/queries";
import { todayKey } from "@/lib/print/today";
import { rangeQuery, readRange } from "@/lib/finances/range";
import { cn } from "@/lib/utils";

export const metadata = { title: "Transactions" };

const PER_PAGE = 50;
const PATH = "/admin/finances/transactions";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; q?: string; kind?: string; group?: string; page?: string; saved?: string }>;
}) {
  await requireAdmin(PATH);
  const params = await searchParams;
  const range = readRange({ ...params, range: params.range ?? "all" }, todayKey());
  const filters = readFilters(params);
  const page = Math.min(Math.max(1, Math.trunc(Number(params.page)) || 1), 100000);
  const db = await financeDb();
  const categories = await getCategories(db);
  const { data, count, error } = await entriesQuery(db, range, filters).range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
  const rows = data ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER_PAGE));

  const keep = { q: filters.q, kind: filters.kind, group: filters.group };
  const query = new URLSearchParams(rangeQuery(range));
  Object.entries(keep).forEach(([k, v]) => v && query.set(k, v));
  const pageLink = (n: number) => `${PATH}?${query}&page=${n}`;

  return (
    <div className="space-y-6">
      {params.saved === "added" && <p role="status" className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">Saved.</p>}
      <RangePicker path={PATH} range={range} keep={keep} />
      <form action={PATH} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end">
        <input type="hidden" name="range" value={range.preset} />
        {range.preset === "custom" && range.from && <input type="hidden" name="from" value={range.from} />}
        {range.preset === "custom" && range.to && <input type="hidden" name="to" value={range.to} />}
        <label className="text-sm font-semibold">
          Search
          <input type="search" name="q" defaultValue={filters.q} placeholder="Name, email, amount, Stripe ID" className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Type
          <select name="kind" defaultValue={filters.kind} className={inputClass}>
            <option value="">Everything</option>
            {Object.entries(KIND_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Source or category
          <select name="group" defaultValue={filters.group} className={inputClass}>
            <option value="">All</option>
            <optgroup label="Income source">
              {Object.entries(SOURCE_LABEL).map(([k, label]) => <option key={k} value={`source:${k}`}>{label}</option>)}
            </optgroup>
            <optgroup label="Expense category">
              {categories.map((c) => <option key={c.id} value={`category:${c.id}`}>{c.name}</option>)}
            </optgroup>
          </select>
        </label>
        <button className={plainButton}>Filter</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{(count ?? 0).toLocaleString("en-US")} {count === 1 ? "record" : "records"}</p>
        <a href={`/admin/finances/export?${query}`} download className={plainButton}>
          <Download className="h-4 w-4" aria-hidden="true" /> Export these to CSV
        </a>
      </div>

      {error && <p role="alert" className="text-sm text-brand">The records couldn&apos;t be loaded. Please reload the page.</p>}
      {!error && rows.length === 0 && <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Nothing here yet.</p>}
      {rows.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/finances/${r.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm hover:bg-surface-muted">
                <span className="min-w-0 flex-1 basis-56">
                  <span className={cn("block truncate font-semibold", r.voided_at && "line-through")}>{r.counterparty || KIND_LABEL[r.kind]}</span>
                  <span className="text-muted">
                    {[formatCalendarDay(r.occurred_on), KIND_LABEL[r.kind], groupLabel(r, categories), r.payment_method && METHOD_LABEL[r.payment_method], r.receipt_path && "Receipt"]
                      .filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-right tabular-nums">
                  <span className={cn("block font-semibold", r.voided_at && "line-through")}>{formatCents(r.amount_cents)}</span>
                  {r.voided_at ? <span className="text-muted">Voided</span>
                    : r.kind === "transfer" ? <span className="text-muted">Not counted</span>
                    : r.fee_cents !== 0 && <span className="text-muted">Fee {formatCents(r.fee_cents)}, net {formatCents(r.net_cents)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageLink(page - 1)} className={plainButton}>Newer</Link> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={pageLink(page + 1)} className={plainButton}>Older</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
