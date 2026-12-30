import NextImage from "next/image";
import Link from "next/link";
import { ExternalLink, Layers, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";
import { seriesHref } from "@/lib/content/series";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { setSeriesArchivedForm } from "./actions";

export const metadata = { title: "Series" };
export const dynamic = "force-dynamic";

export default async function SeriesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireStaff("/admin/series");
  const { notice } = await searchParams;
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const [{ data: series, error }, { data: parts }] = await Promise.all([
    supabase.from("series").select("*").order("created_at", { ascending: false }),
    supabase.from("articles").select("series_id, status").not("series_id", "is", null).limit(1000),
  ]);

  const countFor = (id: string) => {
    const own = (parts ?? []).filter((p) => p.series_id === id);
    return { total: own.length, live: own.filter((p) => p.status === "published").length };
  };
  const groups = [
    { label: "Series", rows: (series ?? []).filter((s) => !s.archived_at) },
    { label: "Archived", rows: (series ?? []).filter((s) => s.archived_at) },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Newsroom</p>
          <h1 className="mt-1 font-serif text-3xl font-bold">Series</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Stories told in parts. Add an article to one from the article editor. A series
            appears on the site once its first part is published.
          </p>
        </div>
        <Link
          href="/admin/series/new"
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground"
        >
          <Plus className="h-4 w-4" aria-hidden /> New series
        </Link>
      </header>

      {notice && (
        <p role="status" className="mt-6 rounded-lg bg-surface px-4 py-3 text-sm text-muted">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-6 rounded-lg bg-brand/10 px-4 py-3 text-sm text-brand">
          Series need the 0034 database update before they can be used.
        </p>
      )}

      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="mt-6">
          {group.label === "Archived" && (
            <>
              <h2 className="font-serif text-lg font-bold">Archived</h2>
              <p className="mt-1 text-sm text-muted">
                Off the Series page and out of the article editor. Their own pages and the links
                on their articles still work.
              </p>
            </>
          )}
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {group.rows.map((s) => {
              const { total, live } = countFor(s.id);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                  <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-background">
                    {s.cover_image_url ? (
                      <NextImage src={s.cover_image_url} alt="" fill sizes="64px" className="object-cover" unoptimized />
                    ) : (
                      <span className="flex h-full items-center justify-center">
                        <Layers className="h-5 w-5 text-muted" aria-hidden />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 basis-48">
                    <Link
                      href={`/admin/series/${s.id}`}
                      className="block break-words font-medium hover:text-brand"
                    >
                      {s.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {s.status === "complete" ? "Complete" : "Ongoing"} · {live} published
                      {total > live ? `, ${total - live} not yet` : ""}
                      {s.planned_parts ? ` · ${s.planned_parts} planned` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {live > 0 && (
                      <Link
                        href={seriesHref(s.slug)}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:text-brand"
                      >
                        View <ExternalLink className="h-3 w-3" aria-hidden />
                      </Link>
                    )}
                    <Link
                      href={`/admin/series/${s.id}`}
                      className="rounded-md px-2 py-1 text-xs font-semibold text-muted hover:text-brand"
                    >
                      Edit<span className="sr-only"> {s.title}</span>
                    </Link>
                    <form action={setSeriesArchivedForm}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="archive" value={s.archived_at ? "false" : "true"} />
                      {s.archived_at ? (
                        <button
                          type="submit"
                          className="rounded-md px-2 py-1 text-xs font-semibold text-muted hover:text-brand"
                        >
                          Restore<span className="sr-only"> {s.title}</span>
                        </button>
                      ) : (
                        <ConfirmSubmit
                          message={`Archive “${s.title}”? It leaves the Series page and the article editor. Its articles aren't changed, and you can restore it.`}
                          className="rounded-md px-2 py-1 text-xs font-semibold text-muted hover:text-brand"
                        >
                          Archive<span className="sr-only"> {s.title}</span>
                        </ConfirmSubmit>
                      )}
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!error && groups.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center">
          <p className="font-serif text-xl font-bold">No series yet</p>
          <p className="mt-2 text-sm text-muted">Create one, then add articles to it.</p>
        </div>
      )}
    </div>
  );
}
