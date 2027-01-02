import { ActionForm } from "@/components/admin/finances/action-form";
import { AmountField, CategoryField, DescriptionField, MethodField } from "@/components/admin/finances/entry-fields";
import { inputClass, panel, plainButton } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { formatCalendarDay } from "@/lib/dates";
import { HAND_METHODS, METHOD_LABEL } from "@/lib/finances/labels";
import { formatCents } from "@/lib/finances/money";
import { financeDb, getCategories } from "@/lib/finances/queries";
import { todayKey } from "@/lib/print/today";
import { addRecurring, saveCategory, stopRecurring } from "../actions";

export const metadata = { title: "Repeating expenses and categories" };

const SAVED: Record<string, string> = {
  category: "Category saved.",
  recurring: "Repeating expense saved. Any dates already due have been added.",
  stopped: "Stopped. What was already added stays on record.",
};

export default async function FinanceSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin("/admin/finances/settings");
  const { saved } = await searchParams;
  const db = await financeDb();
  const [categories, { data: recurring }] = await Promise.all([
    getCategories(db),
    db.from("finance_recurring").select("*").order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-8">
      {saved && SAVED[saved] && <p role="status" className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">{SAVED[saved]}</p>}

      <section className={panel}>
        <h2 className="font-serif text-xl font-bold">Repeating expenses</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Each one is added to Transactions by itself on the day it&apos;s due. If a price changes, stop it and add a new one.
        </p>
        {(recurring ?? []).length > 0 && (
          <ul className="mt-5 divide-y divide-border border-y border-border">
            {recurring!.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">{r.counterparty}: {formatCents(r.amount_cents)} {r.repeats === "monthly" ? "a month" : "a year"}</p>
                  <p className="text-muted">
                    {categories.find((c) => c.id === r.category_id)?.name} · {METHOD_LABEL[r.payment_method]} · From {formatCalendarDay(r.starts_on)}
                    {r.ends_on && ` · Stopped ${formatCalendarDay(r.ends_on)}`}
                  </p>
                </div>
                {!r.ends_on && (
                  <ActionForm action={stopRecurring} submit={<>Stop<span className="sr-only"> {r.counterparty}</span></>} confirm={`Stop the repeating expense for ${r.counterparty}?`} buttonClass={plainButton}>
                    <input type="hidden" name="id" value={r.id} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
        <h3 className="mb-4 mt-6 font-semibold">Add a repeating expense</h3>
        <ActionForm key={recurring?.length} action={addRecurring} submit="Save repeating expense" className="max-w-2xl space-y-6">
          <input type="hidden" name="id" value={crypto.randomUUID()} />
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              First date paid
              <input type="date" name="date" required min="2000-01-01" defaultValue={todayKey()} aria-describedby="first-date-hint" className={inputClass} />
              <span id="first-date-hint" className="mt-1 block text-xs font-normal text-muted">If it&apos;s in the past, every payment since then is added too.</span>
            </label>
            <label className="text-sm font-semibold">
              Repeats
              <select name="repeats" defaultValue="monthly" className={inputClass}>
                <option value="monthly">Every month</option>
                <option value="yearly">Every year</option>
              </select>
            </label>
            <AmountField />
            <CategoryField categories={categories} />
            <label className="text-sm font-semibold">
              Paid to
              <input name="counterparty" required maxLength={200} autoComplete="off" className={inputClass} />
            </label>
            <MethodField methods={HAND_METHODS} />
            <DescriptionField />
          </div>
        </ActionForm>
      </section>

      <section className={panel}>
        <h2 className="font-serif text-xl font-bold">Expense categories</h2>
        <p className="mt-1 text-sm text-muted">Renaming one renames it everywhere, past expenses included.</p>
        <ul className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2">
          {categories.map((c) => (
            <li key={`${c.id}-${c.name}`}>
              <ActionForm action={saveCategory} submit={<>Rename<span className="sr-only"> {c.name}</span></>} buttonClass={plainButton} className="grid grid-cols-[1fr_auto] items-end gap-3">
                <input type="hidden" name="id" value={c.id} />
                <input name="name" required maxLength={60} defaultValue={c.name} aria-label={`New name for ${c.name}`} className={inputClass} />
              </ActionForm>
            </li>
          ))}
        </ul>
        <ActionForm key={categories.length} action={saveCategory} submit="Add category" className="mt-6 max-w-md space-y-3 border-t border-border pt-5">
          <label className="block text-sm font-semibold">
            New category
            <input name="name" required maxLength={60} className={inputClass} />
          </label>
        </ActionForm>
      </section>
    </div>
  );
}
