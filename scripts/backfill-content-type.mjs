#!/usr/bin/env node
/**
 * Backfill articles.content_type (migration 0022) from each article's
 * section and lead byline, using the same rules as the editor's suggestion
 * (src/lib/content/content-type.ts).
 *
 * Prints every assignment for review. Writes nothing unless --apply is given.
 *
 *   node scripts/backfill-content-type.mjs              # dry run: print the plan
 *   node scripts/backfill-content-type.mjs --apply      # write it
 *   node scripts/backfill-content-type.mjs --overwrite  # also re-derive rows that
 *                                                       # already have a type
 *   node scripts/backfill-content-type.mjs --sql        # print SQL instead, for the
 *                                                       # Supabase SQL editor
 *   node scripts/backfill-content-type.mjs --from-json rows.json
 *        # plan from exported rows (id, slug, title, status, category_slug,
 *        # author_name, author_role, content_type) instead of the database
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (drafts aren't
 * readable without the service role). Run migration 0022 first.
 *
 * Press material gets no stored content_source: the label falls back to the
 * byline name ("From Northeastern State University"), and an editor can set a
 * different organization in the editor.
 */

import { readFileSync } from "node:fs";
import { deriveContentType, contentTypeLabel } from "../src/lib/content/content-type.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const overwrite = args.includes("--overwrite");
const asSql = args.includes("--sql");
const jsonIndex = args.indexOf("--from-json");
const jsonPath = jsonIndex >= 0 ? args[jsonIndex + 1] : null;

async function loadRows() {
  if (jsonPath) return JSON.parse(readFileSync(jsonPath, "utf8"));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // A dry run can make do with the public key; it sees published articles only.
  const key = serviceKey || (apply ? "" : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !key) {
    console.error(
      apply
        ? "--apply needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
        : "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or pass --from-json."
    );
    process.exit(1);
  }
  if (!serviceKey) console.error("No service role key: planning from published articles only.\n");
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const select = (withType) =>
    supabase
      .from("articles")
      .select(
        `id, slug, title, status, published_at, ${withType ? "content_type, " : ""}category:categories(slug), author:authors!articles_author_id_fkey(name, role)`
      )
      .order("published_at", { ascending: false, nullsFirst: false });
  let { data, error } = await select(true);
  if (error?.message.includes("content_type") && !apply) {
    console.error("content_type column missing (migration 0022 not run): planning as if every row is unset.\n");
    ({ data, error } = await select(false));
  }
  if (error) {
    console.error(`Couldn't read articles: ${error.message}`);
    if (error.message.includes("content_type")) console.error("Run migration 0022 first.");
    process.exit(1);
  }
  return {
    supabase,
    rows: data.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      status: r.status,
      content_type: r.content_type ?? null,
      category_slug: r.category?.slug ?? null,
      author_name: r.author?.name ?? null,
      author_role: r.author?.role ?? null,
    })),
  };
}

const loaded = await loadRows();
const rows = Array.isArray(loaded) ? loaded : loaded.rows;
const supabase = Array.isArray(loaded) ? null : loaded.supabase;

const plan = rows.map((row) => {
  const derived = deriveContentType({
    categorySlug: row.category_slug,
    authorRole: row.author_role,
    authorName: row.author_name,
  });
  const keep = Boolean(row.content_type) && !overwrite;
  return { row, derived, keep };
});

const pad = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));
if (!asSql) {
  console.log(
    `${pad("LABEL", 38)} ${pad("WHY", 34)} ${pad("STATUS", 10)} ${pad("SECTION", 15)} ${pad("BYLINE", 28)} TITLE`
  );
  for (const { row, derived, keep } of plan) {
    const label = keep
      ? `(kept) ${row.content_type}`
      : contentTypeLabel(derived.type, derived.source);
    console.log(
      `${pad(label, 38)} ${pad(keep ? "already set" : derived.reason, 34)} ${pad(row.status ?? "", 10)} ${pad(row.category_slug ?? "—", 15)} ${pad(row.author_name ?? "—", 28)} ${row.title}`
    );
  }
  const counts = plan
    .filter((p) => !p.keep)
    .reduce((acc, p) => ((acc[p.derived.type] = (acc[p.derived.type] ?? 0) + 1), acc), {});
  console.log(
    `\n${plan.length} articles: ${Object.entries(counts)
      .map(([t, n]) => `${n} ${t}`)
      .join(", ")}${plan.some((p) => p.keep) ? `, ${plan.filter((p) => p.keep).length} kept` : ""}.`
  );
}

const changes = plan.filter((p) => !p.keep);

if (asSql) {
  const byType = new Map();
  for (const { row, derived } of changes) {
    if (!byType.has(derived.type)) byType.set(derived.type, []);
    byType.get(derived.type).push(row.id);
  }
  for (const [type, ids] of byType) {
    const guard = overwrite ? "" : " and content_type is null";
    console.log(
      `update public.articles set content_type = '${type}' where id in (${ids.map((id) => `'${id}'`).join(", ")})${guard};`
    );
  }
} else if (apply) {
  if (!supabase) {
    console.error("\n--apply needs the database, not --from-json.");
    process.exit(1);
  }
  let written = 0;
  for (const { row, derived } of changes) {
    let query = supabase.from("articles").update({ content_type: derived.type }).eq("id", row.id);
    if (!overwrite) query = query.is("content_type", null);
    const { error } = await query;
    if (error) console.error(`  ${row.slug}: ${error.message}`);
    else written++;
  }
  console.log(`Wrote ${written} of ${changes.length}.`);
} else {
  console.log("Dry run. Nothing written; pass --apply to save.");
}
