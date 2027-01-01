import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/roles";
import { isId } from "@/lib/finances/entries";
import { financeDb } from "@/lib/finances/queries";

/** Opens a receipt through a link that works for one minute. Administrators only, here and in storage. */
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (user?.profile.role !== "admin") return NextResponse.json({ error: "Administrators only." }, { status: 403 });
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const db = await financeDb();
  const { data: entry } = await db.from("finance_entries").select("receipt_path").eq("id", id).maybeSingle();
  const { data: link } = entry?.receipt_path
    ? await db.storage.from("finance-receipts").createSignedUrl(entry.receipt_path, 60)
    : { data: null };
  if (!link) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.redirect(link.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
