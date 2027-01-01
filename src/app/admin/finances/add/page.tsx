import Link from "next/link";
import { ActionForm } from "@/components/admin/finances/action-form";
import { EntryFields } from "@/components/admin/finances/entry-fields";
import { panel } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";

import { HAND_SOURCES } from "@/lib/finances/labels";
import { financeDb, getCategories } from "@/lib/finances/queries";
import { todayKey } from "@/lib/print/today";
import { addEntry } from "../actions";

export const metadata = { title: "Add a record" };

export default async function AddEntryPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireAdmin("/admin/finances/add");
  const kind = (await searchParams).type === "expense" ? "expense" : "income";
  const today = todayKey();
  const categories = kind === "expense" ? await getCategories(await financeDb()) : [];
  const link = "font-semibold text-accent underline underline-offset-2";

  return (
    <section className={`${panel} max-w-2xl`}>
      <h2 className="font-serif text-2xl font-bold">{kind === "expense" ? "Add an expense" : "Add income"}</h2>
      <p className="mb-6 mt-2 text-sm text-muted">
        {kind === "expense" ? (
          <>Leave out Stripe&apos;s fees: they are recorded automatically. If this is paid every month or year, set up a{" "}
            <Link href="/admin/finances/settings" className={link}>repeating expense</Link> instead.</>
        ) : (
          <>For checks, cash, donations, and sponsorships. Anything paid through Stripe is recorded automatically. For an ad paid by check or cash, use the{" "}
            <Link href="/admin/advertising#record-payment" className={link}>Advertising page</Link>; it shows up here by itself.</>
        )}
      </p>
      <ActionForm key={kind} action={addEntry} submit={kind === "expense" ? "Save expense" : "Save income"} className="space-y-6">
        <input type="hidden" name="id" value={crypto.randomUUID()} />
        <input type="hidden" name="kind" value={kind} />
        <EntryFields kind={kind} today={today} sources={HAND_SOURCES} categories={categories} />
      </ActionForm>
    </section>
  );
}
