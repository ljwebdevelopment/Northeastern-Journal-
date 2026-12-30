import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";
import { SeriesForm } from "@/components/admin/series-form";
import { StatusBadge } from "@/components/admin/status-badge";

export const metadata = { title: "Edit Series" };
export const dynamic = "force-dynamic";

export default async function EditSeriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  await requireStaff(`/admin/series/${id}`);
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const [{ data: series }, { data: parts }] = await Promise.all([
    supabase.from("series").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("articles")
      .select("id, title, status, scheduled_for, series_part")
      .eq("series_id", id)
      .order("series_part"),
  ]);
  if (!series) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/admin/series"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All series
      </Link>
      <h1 className="mt-3 break-words font-serif text-3xl font-bold">{series.title}</h1>
      {series.archived_at && <p className="mt-2 text-sm text-muted">This series is archived.</p>}
      {created && (
        <p role="status" className="mt-4 rounded-lg bg-surface px-4 py-3 text-sm text-muted">
          Series created. Pick it in an article&apos;s Series box to add the first part.
        </p>
      )}
      <div className="mt-6">
        <SeriesForm series={series} isLive={(parts ?? []).some((p) => p.status === "published")} />
      </div>

      <section className="mt-8 rounded-xl border border-border bg-surface p-5">
        <h2 className="font-serif text-lg font-bold">Parts</h2>
        {parts && parts.length > 0 ? (
          <ul className="mt-3 divide-y divide-border">
            {parts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="w-14 shrink-0 text-muted">Part {p.series_part}</span>
                <Link
                  href={`/admin/articles/${p.id}`}
                  className="min-w-0 flex-1 break-words font-medium hover:text-brand"
                >
                  {p.title}
                </Link>
                <StatusBadge status={p.status} scheduledFor={p.scheduled_for} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">No articles yet.</p>
        )}
      </section>
    </div>
  );
}
