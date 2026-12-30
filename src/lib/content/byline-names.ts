import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/** "A", "A and B", or "A, B and C". Null when there is nobody. */
export function joinNames(names: readonly (string | null | undefined)[]): string | null {
  const list = names.filter((n): n is string => Boolean(n));
  if (list.length <= 1) return list[0] ?? null;
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * Adds co-authors to each row's author name, so an email credits everyone on
 * the byline. Its own query: a database without migration 0018 just keeps the
 * lead author's name.
 */
export async function withCoAuthorNames<
  T extends { id: string; author: { name: string } | null },
>(supabase: SupabaseClient<Database>, rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  const { data } = await supabase
    .from("article_coauthors")
    .select("article_id, position, author:authors(name)")
    .in("article_id", rows.map((r) => r.id))
    .order("position");
  const extra = new Map<string, string[]>();
  for (const row of (data ?? []) as unknown as {
    article_id: string;
    author: { name: string } | null;
  }[]) {
    if (!row.author) continue;
    extra.set(row.article_id, [...(extra.get(row.article_id) ?? []), row.author.name]);
  }
  return rows.map((row) => {
    const name = joinNames([row.author?.name, ...(extra.get(row.id) ?? [])]);
    return extra.has(row.id) && name ? { ...row, author: { ...row.author, name } } : row;
  });
}
