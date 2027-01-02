import { Download } from "lucide-react";
import { panel, plainButton } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { formatCalendarDay } from "@/lib/dates";
import { missingDonationsSetup } from "@/lib/donations/config";
import { donorType } from "@/lib/donations/donors";
import { formatCents } from "@/lib/finances/money";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata = { title: "Donors" };
export const dynamic = "force-dynamic";

/** Private: administrators only, here and in the database. */
export default async function DonorsPage() {
  await requireAdmin("/admin/donors");
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data: donors, error } = await supabase.rpc("donor_list");
  if (error) console.error("[donors]", error.message);
  const missing = missingDonationsSetup();
  const head = "px-4 py-3 font-semibold";

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Administrators only</p>
          <h1 className="mt-1 font-serif text-3xl font-bold">Donors</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Everyone who has given, by card, check, or cash. Totals are after refunds. Names, emails, and messages are
            private, so keep downloaded lists safe.
          </p>
        </div>
        {/* A plain link: the browser's own download handling is best. */}
        <a href="/admin/donors/export" download className={plainButton}>
          <Download className="h-4 w-4" aria-hidden="true" /> Export to CSV
        </a>
      </header>

      {missing.length > 0 && (
        <div className={`${panel} mt-6 text-sm`}>
          <p className="font-semibold">Online donations are closed, so the button on /donate reads &ldquo;Coming soon&rdquo;. Still to do:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
          <p className="mt-2 text-muted">Steps are in docs/DONATIONS.md.</p>
        </div>
      )}

      {error && <p role="alert" className={`${panel} mt-6 text-sm`}>The donor list couldn&apos;t be loaded. If this page is new, database migration 0037 still needs to be run.</p>}
      {donors?.length === 0 && <p className={`${panel} mt-6 text-sm text-muted`}>No donations yet.</p>}
      {donors && donors.length > 0 && (
        <div role="region" aria-label="Donors" tabIndex={0} className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={head}>Donor</th>
                <th scope="col" className={`${head} text-right`}>Total given</th>
                <th scope="col" className={head}>Last donation</th>
                <th scope="col" className={head}>Type</th>
                <th scope="col" className={head}>Message</th>
              </tr>
            </thead>
            <tbody>
              {donors.map((d) => (
                <tr key={d.donor} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="px-4 py-3 font-normal [overflow-wrap:anywhere]">
                    <span className="block font-semibold">{d.name || "No name given"}</span>
                    {d.email && <a href={`mailto:${d.email}`} className="text-muted underline">{d.email}</a>}
                  </th>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">{formatCents(d.total_cents)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{d.last_on ? formatCalendarDay(d.last_on) : ""}</td>
                  <td className="px-4 py-3">{donorType(d)}</td>
                  <td className="max-w-sm px-4 py-3">
                    {d.messages.map((m, i) => (
                      <p key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere] [&+p]:mt-2">
                        {d.messages.length > 1 && <span className="text-muted">{formatCalendarDay(m.on)}: </span>}
                        {m.text}
                      </p>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
