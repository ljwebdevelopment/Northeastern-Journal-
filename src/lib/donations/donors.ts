import { csvCell } from "@/lib/csv";
import { plainCents } from "@/lib/finances/money";
import type { DonorRow } from "@/lib/supabase/types";

export function donorType(d: Pick<DonorRow, "monthly" | "ever_monthly">): string {
  if (d.monthly === "problem") return "Monthly, payment problem";
  if (d.monthly === "ended") return "Monthly, ended";
  // Monthly checks have no Stripe subscription to report on.
  return d.monthly === "active" || d.ever_monthly ? "Monthly" : "One time";
}

export function donorsCsv(donors: DonorRow[]): string {
  const rows = donors.map((d) => [
    d.name, d.email, plainCents(d.total_cents), d.last_on, donorType(d),
    d.messages.map((m) => (d.messages.length > 1 ? `${m.on}: ${m.text}` : m.text)).join("\n"),
  ]);
  return [["Name", "Email", "Total given", "Last donation", "Type", "Message"], ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
