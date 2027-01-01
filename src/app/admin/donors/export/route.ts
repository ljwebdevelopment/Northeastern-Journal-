import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/roles";
import { donorsCsv } from "@/lib/donations/donors";
import { todayKey } from "@/lib/print/today";
import { createServerSupabase } from "@/lib/supabase/server";

/** The Donors list as CSV. Administrators only; the database checks again. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (user?.profile.role !== "admin") return NextResponse.json({ error: "Administrators only." }, { status: 403 });
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { data, error } = await supabase.rpc("donor_list");
  if (error) return NextResponse.json({ error: "The export failed. Please try again." }, { status: 500 });
  // The BOM makes Excel read the file as UTF-8, so accented names survive.
  return new NextResponse(`\uFEFF${donorsCsv(data)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="donors-${todayKey()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
