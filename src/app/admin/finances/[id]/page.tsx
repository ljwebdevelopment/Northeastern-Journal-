import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/finances/action-form";
import { EntryFields } from "@/components/admin/finances/entry-fields";
import { inputClass, panel, plainButton } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { formatCalendarDay, formatShortDateTime } from "@/lib/dates";
import { isId } from "@/lib/finances/entries";
import { AD_SOURCES, HAND_SOURCES, KIND_LABEL, METHOD_LABEL, SOURCE_LABEL } from "@/lib/finances/labels";
import { formatCents } from "@/lib/finances/money";
import { financeDb, getCategories, groupLabel } from "@/lib/finances/queries";
import { todayKey } from "@/lib/print/today";
import type { FinanceCategoryRow, FinanceEntryRow, FinanceHistoryRow } from "@/lib/supabase/types";
import { editEntry, voidEntry } from "../actions";

export const metadata = { title: "Record" };

const ORIGIN: Record<FinanceEntryRow["origin"], string> = {
  stripe: "From Stripe",
  manual: "Entered by hand",
  ads_page: "Entered on the Advertising page",
  recurring: "Added by a repeating expense",
};

const FIELDS: [keyof FinanceEntryRow, string][] = [
  ["occurred_on", "Date"], ["amount_cents", "Amount"], ["source", "For"], ["category_id", "Category"], ["counterparty", "Name"], ["customer_email", "Email"],
  ["description", "Description"], ["payment_method", "Payment method"], ["receipt_path", "Receipt"],
];

function show(key: keyof FinanceEntryRow, value: unknown, categories: FinanceCategoryRow[]): string {
  if (value === null || value === undefined || value === "") return "none";
  if (key === "occurred_on") return formatCalendarDay(String(value));
  if (key === "amount_cents") return formatCents(Number(value));
  if (key === "source") return SOURCE_LABEL[value as keyof typeof SOURCE_LABEL];
  if (key === "category_id") return categories.find((c) => c.id === value)?.name ?? "a removed category";
  if (key === "payment_method") return METHOD_LABEL[value as keyof typeof METHOD_LABEL];
  if (key === "receipt_path") return "a file";
  return String(value);
}

function changes(h: FinanceHistoryRow, categories: FinanceCategoryRow[]): string[] {
  if (h.action === "voided") return [`Reason: ${h.after.void_reason}`];
  if (!h.before) return [];
  return FIELDS.filter(([key]) => h.before![key] !== h.after[key]).map(([key, label]) =>
    key === "receipt_path" && h.before![key] ? "Receipt replaced" : `${label}: ${show(key, h.before![key], categories)} → ${show(key, h.after[key], categories)}`
  );
}

export default async function EntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/finances/${id}`);
  const { saved } = await searchParams;
  if (!isId(id)) notFound();
  const db = await financeDb();
  const { data: entry } = await db.from("finance_entries").select("*").eq("id", id).maybeSingle();
  if (!entry) notFound();

  const [categories, { data: history }, { data: people }, { data: linked }] = await Promise.all([
    getCategories(db),
    db.from("finance_history").select("*").eq("entry_id", id).order("id", { ascending: false }),
    db.from("profiles").select("id, full_name, email").eq("role", "admin"),
    db.from("finance_entries").select("id, kind, occurred_on, amount_cents")
      .or(`original_entry_id.eq.${id}${entry.original_entry_id ? `,id.eq.${entry.original_entry_id}` : ""}`).order("occurred_on"),
  ]);
  const who = (user: string | null) => {
    const person = people?.find((p) => p.id === user);
    return person ? person.full_name || person.email : user ? "A former administrator" : "The website";
  };

  const byHand = entry.origin !== "stripe";
  const editable = byHand && !entry.voided_at;
  const facts: [string, React.ReactNode][] = [
    ["Date", entry.occurred_at ? `${formatShortDateTime(entry.occurred_at)} Central` : formatCalendarDay(entry.occurred_on)],
    ["Amount", formatCents(entry.amount_cents)],
    ...(byHand ? [] : ([["Stripe fee", formatCents(entry.fee_cents)], ["Net", formatCents(entry.net_cents)]] as [string, React.ReactNode][])),
    [entry.source ? "For" : "Category", groupLabel(entry, categories)],
    ["Email", entry.customer_email],
    ["Payment method", entry.payment_method && METHOD_LABEL[entry.payment_method]],
    ["Description", entry.description],
    ["Receipt", entry.receipt_path && <a key="r" href={`/admin/finances/${id}/receipt`} target="_blank" className="font-semibold text-accent underline">Open receipt</a>],
    ["Stripe ID", entry.stripe_object_id],
    ["Stripe charge", entry.stripe_charge_id !== entry.stripe_object_id && entry.stripe_charge_id],
    ["Stripe customer", entry.stripe_customer_id],
    ["Stripe ledger ID", entry.stripe_balance_transaction_id],
    ["Recorded", ORIGIN[entry.origin]],
    ["Voided", entry.voided_at && `${formatShortDateTime(entry.voided_at)} by ${who(entry.voided_by)}: ${entry.void_reason}`],
  ];

  return (
    <div className="max-w-3xl space-y-6">
      {(saved === "edited" || saved === "voided") && (
        <p role="status" className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">{saved === "edited" ? "Changes saved." : "Voided. It no longer counts toward any total."}</p>
      )}
      <section className={panel}>
        <p className="text-sm font-semibold text-muted">{KIND_LABEL[entry.kind]}{entry.voided_at && ", voided"}</p>
        <h2 className="font-serif text-2xl font-bold">{entry.counterparty || KIND_LABEL[entry.kind]}</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          {facts.filter(([, v]) => v).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="[overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        {!byHand && <p className="mt-4 text-sm text-muted">Stripe records can&apos;t be edited. To change one, refund or correct it in Stripe.</p>}
        {linked && linked.length > 0 && (
          <div className="mt-5 border-t border-border pt-4 text-sm">
            <h3 className="font-semibold">Linked records</h3>
            <ul className="mt-2 space-y-1">
              {linked.map((l) => (
                <li key={l.id}>
                  <Link href={`/admin/finances/${l.id}`} className="text-accent underline">
                    {l.id === entry.original_entry_id ? "Original payment" : KIND_LABEL[l.kind]}, {formatCalendarDay(l.occurred_on)}, {formatCents(l.amount_cents)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {editable && (
        <section className={panel}>
          <h2 className="mb-5 font-serif text-xl font-bold">Edit</h2>
          <ActionForm key={entry.updated_at} action={editEntry} submit="Save changes" className="space-y-6">
            <input type="hidden" name="id" value={id} />
            <EntryFields
              kind={entry.kind === "expense" ? "expense" : "income"}
              today={todayKey()}
              sources={entry.origin === "ads_page" ? AD_SOURCES : [...HAND_SOURCES, ...AD_SOURCES]}
              categories={categories}
              entry={entry}
            />
          </ActionForm>
        </section>
      )}
      {editable && (
        <section className={panel}>
          <h2 className="font-serif text-xl font-bold">Void</h2>
          <p className="mt-1 text-sm text-muted">Takes it out of every total but keeps it on record. This can&apos;t be undone.</p>
          <ActionForm action={voidEntry} submit="Void this record" confirm="Void this record? This can't be undone." buttonClass={plainButton} className="mt-4 space-y-4">
            <input type="hidden" name="id" value={id} />
            <label className="block text-sm font-semibold">
              Reason
              <input name="reason" required maxLength={500} className={inputClass} />
            </label>
          </ActionForm>
        </section>
      )}

      {byHand && (
        <section className={panel}>
          <h2 className="font-serif text-xl font-bold">History</h2>
          <ol className="mt-3 space-y-4 text-sm">
            {(history ?? []).map((h) => (
              <li key={h.id}>
                <p><strong>{h.action === "added" ? "Added" : h.action === "edited" ? "Edited" : "Voided"}</strong> by {who(h.changed_by)}, {formatShortDateTime(h.changed_at)}</p>
                <ul className="text-muted">{changes(h, categories).map((c) => <li key={c}>{c}</li>)}</ul>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
