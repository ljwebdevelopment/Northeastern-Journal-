import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * Puts guest writers' names where dashboard lists and the newsletter expect
 * the author's. Read in its own query so a database without migration 0032
 * just keeps the names it had.
 */
export async function withGuestNames<T extends { id: string }>(
  supabase: SupabaseClient<Database>,
  rows: T[]
): Promise<T[]> {
  if (rows.length === 0) return rows;
  const { data } = await supabase
    .from("articles")
    .select("id, guest_name")
    .not("guest_name", "is", null);
  if (!data?.length) return rows;
  const names = new Map(data.map((r) => [r.id, r.guest_name]));
  return rows.map((row) =>
    names.has(row.id) ? { ...row, author: { name: names.get(row.id) } } : row
  );
}
