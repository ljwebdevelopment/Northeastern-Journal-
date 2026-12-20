import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/roles";
import { firstIssueForToday, todayKey } from "@/lib/print/today";
import { issueLabel } from "@/lib/print/first-issue";
import { getsIssue } from "@/lib/print/mailing-list";
import type { PrintSubscriberRow } from "@/lib/supabase/types";

/**
 * The print mailing list as CSV, for the printer or mail house.
 *
 *   ?issue=YYYY-MM  everyone who gets that month's issue (default: the next one)
 *   ?all=1          every print subscriber ever, with status, for your records
 *
 * Runs as the signed-in user, so the admin-only RLS policy on
 * print_subscribers decides what comes back; the role check is a second guard.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.profile.role !== "admin") {
    return NextResponse.json({ error: "Administrators only." }, { status: 403 });
  }
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });

  const { data, error } = await supabase
    .from("print_subscribers")
    .select("*")
    .order("postal_code", { ascending: true })
    .order("name", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const params = request.nextUrl.searchParams;
  const all = params.get("all") === "1";
  const requested = params.get("issue") ?? "";
  const issue = /^\d{4}-\d{2}$/.test(requested)
    ? requested
    : firstIssueForToday();

  const rows = ((data ?? []) as PrintSubscriberRow[]).filter((r) => all || getsIssue(r, issue));

  const columns = all
    ? (["name", "address_line1", "address_line2", "city", "state", "postal_code", "country", "email", "status", "cancel_at_period_end", "first_issue", "current_period_end", "created_at"] as const)
    : (["name", "address_line1", "address_line2", "city", "state", "postal_code", "country", "email"] as const);

  const lines = [
    columns.join(","),
    ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(",")),
  ];
  const filename = all
    ? `print-subscribers-all-${todayKey()}.csv`
    : `print-mailing-list-${issueLabel(issue).replace(" ", "-").toLowerCase()}.csv`;

  // The BOM makes Excel read the file as UTF-8, so accented names survive.
  return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Quotes a CSV value and defuses spreadsheet formula injection (=, +, -, @). */
function csvCell(value: unknown): string {
  if (value == null) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
