import Link from "next/link";
import {
  HAND_METHODS, INCOME_METHODS, METHOD_LABEL, SOURCE_LABEL, type Source,
} from "@/lib/finances/labels";
import { plainCents } from "@/lib/finances/money";
import type { FinanceCategoryRow, FinanceEntryRow } from "@/lib/supabase/types";
import { inputClass } from "./styles";

/** The fields for income or an expense: blank to add one, filled in to edit one. */
export function EntryFields({
  kind,
  today,
  sources = [],
  categories = [],
  entry,
}: {
  kind: "income" | "expense";
  today: string;
  sources?: Source[];
  categories?: FinanceCategoryRow[];
  entry?: FinanceEntryRow;
}) {
  const expense = kind === "expense";
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <label className="text-sm font-semibold">
        Date paid
        <input type="date" name="date" required min="2000-01-01" max={today} defaultValue={entry?.occurred_on ?? today} className={inputClass} />
      </label>
      <AmountField defaultValue={entry ? plainCents(Math.abs(entry.amount_cents)) : undefined} />
      {expense ? (
        <CategoryField categories={categories} defaultValue={entry?.category_id ?? ""} />
      ) : (
        <label className="text-sm font-semibold">
          What it was for
          <select name="source" required defaultValue={entry?.source ?? ""} className={inputClass}>
            <option value="" disabled>Choose…</option>
            {sources.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
          </select>
        </label>
      )}
      <MethodField methods={expense ? HAND_METHODS : INCOME_METHODS} defaultValue={entry?.payment_method ?? ""} />
      <label className="text-sm font-semibold sm:col-span-2">
        {expense ? "Paid to" : "Received from"}
        <input name="counterparty" required maxLength={200} autoComplete="off" defaultValue={entry?.counterparty ?? ""} className={inputClass} />
      </label>
      {sources.includes("donation_one_time") && (
        <label className="text-sm font-semibold sm:col-span-2">
          Their email (optional)
          <input type="email" name="email" maxLength={254} autoComplete="off" defaultValue={entry?.customer_email ?? ""} aria-describedby="email-hint" className={inputClass} />
          <span id="email-hint" className="mt-1 block text-xs font-normal text-muted">For a donation, this groups everything one person gives on the Donors page.</span>
        </label>
      )}
      <DescriptionField defaultValue={entry?.description ?? ""} />
      {expense && (
        <div className="sm:col-span-2">
          <input type="hidden" name="receipt_path" defaultValue={entry?.receipt_path ?? ""} />
          <label className="text-sm font-semibold">
            {entry?.receipt_path ? "Replace receipt (optional)" : "Receipt (optional)"}
            <input
              type="file"
              name="receipt"
              accept="image/jpeg,image/png,application/pdf"
              aria-describedby="receipt-hint"
              className="mt-1.5 block w-full rounded-lg border border-border bg-background p-2 text-sm font-normal"
            />
          </label>
          <p id="receipt-hint" className="mt-1 text-xs text-muted">
            JPG, PNG, or PDF, up to 10 MB. Only administrators can open it.
            {entry?.receipt_path && <> <Link href={`/admin/finances/${entry.id}/receipt`} prefetch={false} target="_blank" className="underline">Open the current one</Link>.</>}
          </p>
        </div>
      )}
    </div>
  );
}

export function AmountField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label className="text-sm font-semibold">
      Amount ($)
      <input name="amount" required inputMode="decimal" autoComplete="off" placeholder="0.00" defaultValue={defaultValue} className={inputClass} />
    </label>
  );
}

export function CategoryField({ categories, defaultValue = "" }: { categories: FinanceCategoryRow[]; defaultValue?: string }) {
  return (
    <label className="text-sm font-semibold">
      Category
      <select name="category" required defaultValue={defaultValue} className={inputClass}>
        <option value="" disabled>Choose…</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

export function MethodField({ methods, defaultValue = "" }: { methods: typeof HAND_METHODS; defaultValue?: string }) {
  return (
    <label className="text-sm font-semibold">
      Payment method
      <select name="method" required defaultValue={defaultValue} className={inputClass}>
        <option value="" disabled>Choose…</option>
        {methods.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
      </select>
    </label>
  );
}

export function DescriptionField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label className="text-sm font-semibold sm:col-span-2">
      Description (optional)
      <textarea name="description" rows={2} maxLength={1000} defaultValue={defaultValue} className={inputClass} />
    </label>
  );
}
