import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/roles";
import { csvCell } from "@/lib/csv";
import { siteDateKey } from "@/lib/dates";
import { KIND_LABEL, METHOD_LABEL } from "@/lib/finances/labels";
import { plainCents } from "@/lib/finances/money";
import { entriesQuery, financeDb, getCategories, groupLabel, readFilters } from "@/lib/finances/queries";
import { readRange } from "@/lib/finances/range";
import type { FinanceEntryRow } from "@/lib/supabase/types";

/** The transactions list as CSV, with the same dates and filters. Administrators only. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COLUMNS = [
  "Date", "Type", "Source or category", "Name", "Email", "Description", "Payment method", "Amount", "Stripe fee", "Net",
  "Counts toward profit", "Status", "Void reason", "Stripe ID", "Stripe charge", "Stripe ledger ID", "Original record", "Record",
];

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (user?.profile.role !== "admin") return NextResponse.json({ error: "Administrators only." }, { status: 403 });

  const params = Object.fromEntries(request.nextUrl.searchParams);
  const today = siteDateKey(Date.now());
  const range = readRange({ ...params, range: params.range ?? "all" }, today);
  const filters = readFilters(params);
  const db = await financeDb();
  const categories = await getCategories(db);

  // The database hands over at most 1,000 rows at a time.
  const rows: FinanceEntryRow[] = [];
  for (let from = 0; ; from = rows.length) {
    const { data, error, count } = await entriesQuery(db, range, filters).range(from, from + 999);
    if (error) return NextResponse.json({ error: "The export failed. Please try again." }, { status: 500 });
    rows.push(...data);
    if (data.length === 0 || rows.length >= (count ?? 0)) break;
  }

  const lines = rows.map((r) => {
    const counts = !r.voided_at && r.kind !== "unknown";
    // A transfer isn't income or a cost; only a fee charged on one counts.
    const effect = !counts ? 0 : r.kind === "transfer" ? -r.fee_cents : r.net_cents;
    return [
      r.occurred_on, KIND_LABEL[r.kind], groupLabel(r, categories), r.counterparty, r.customer_email, r.description,
      r.payment_method && METHOD_LABEL[r.payment_method], plainCents(r.amount_cents), plainCents(r.fee_cents), plainCents(r.net_cents),
      plainCents(effect), r.voided_at ? "Voided" : "", r.void_reason, r.stripe_object_id, r.stripe_charge_id,
      r.stripe_balance_transaction_id, r.original_entry_id, r.id,
    ].map(csvCell).join(",");
  });
  const name = ["finances", range.from, range.to].filter(Boolean).join("-");
  // The BOM makes Excel read the file as UTF-8, so accented names survive.
  return new NextResponse(`\uFEFF${[COLUMNS.map(csvCell).join(","), ...lines].join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}${range.from || range.to ? "" : `-${today}`}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
