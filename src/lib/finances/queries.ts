import "server-only";

import { createServerSupabase } from "@/lib/supabase/server";
import type { FinanceCategoryRow, FinanceEntryRow } from "@/lib/supabase/types";
import { KIND_LABEL, SOURCE_LABEL, type Kind, type Source } from "./labels";
import { isId } from "./entries";
import type { DateRange } from "./range";

/** Reads for the Finances pages. All run as the signed-in user, so the admin-only database rules decide. */

export type Supabase = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;

export async function financeDb(): Promise<Supabase> {
  const supabase = await createServerSupabase();
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function getCategories(db: Supabase): Promise<FinanceCategoryRow[]> {
  const { data, error } = await db.from("finance_categories").select("*").order("sort_order").order("name");
  if (error) throw new Error(`Loading categories failed: ${error.message}`);
  return data;
}

export interface Filters {
  q: string;
  kind: Kind | "";
  /** "source:print_ad" or "category:<id>" */
  group: string;
}

export function readFilters(params: { q?: string; kind?: string; group?: string }): Filters {
  const kind = params.kind && Object.hasOwn(KIND_LABEL, params.kind) ? (params.kind as Kind) : "";
  const [type, value = ""] = (params.group ?? "").split(":");
  const known = (type === "source" && Object.hasOwn(SOURCE_LABEL, value)) || (type === "category" && isId(value));
  return { q: (params.q ?? "").trim().slice(0, 100), kind, group: known ? `${type}:${value}` : "" };
}

/** The transactions list and the CSV use this same query, so they always agree. */
export function entriesQuery(db: Supabase, range: DateRange, filters: Filters) {
  let query = db.from("finance_entries").select("*", { count: "exact" });
  if (range.from) query = query.gte("occurred_on", range.from);
  if (range.to) query = query.lte("occurred_on", range.to);
  if (filters.kind) query = query.eq("kind", filters.kind);
  const [type, value] = filters.group.split(":");
  if (type === "source") query = query.eq("source", value as Source);
  if (type === "category") query = query.eq("category_id", value);
  if (filters.q) {
    // "$1,450.00" finds 1450.00; % and _ are ordinary characters here.
    const q = filters.q.toLowerCase().replace(/^\$/, "").replace(/(\d),(?=\d{3})/g, "$1");
    query = query.ilike("search_text", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  }
  return query.order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).order("id");
}

/** What an entry was for: its income source or expense category. */
export function groupLabel(entry: Pick<FinanceEntryRow, "source" | "category_id">, categories: FinanceCategoryRow[]): string {
  if (entry.source) return SOURCE_LABEL[entry.source];
  return categories.find((c) => c.id === entry.category_id)?.name ?? "";
}
