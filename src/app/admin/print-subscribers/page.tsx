import { Download } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/roles";
import { isStripeConfigured } from "@/lib/stripe";
import { formatShortDate } from "@/lib/dates";
import { firstIssueForToday } from "@/lib/print/today";
import { issueLabel } from "@/lib/print/first-issue";
import { getsIssue, nextMonth } from "@/lib/print/mailing-list";
import { cn } from "@/lib/utils";
import type { PrintSubscriberRow } from "@/lib/supabase/types";

export const metadata = { title: "Print subscribers" };
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Active",
  past_due: "Payment problem",
  canceled: "Cancelled",
  unpaid: "Unpaid",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
};

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/12 text-emerald-700",
  trialing: "bg-emerald-500/12 text-emerald-700",
  past_due: "bg-amber-500/15 text-amber-800",
};

function Stat({ label, value, note, emphasis }: { label: string; value: number; note?: string; emphasis?: boolean }) {
  return (
    <div className={cn("rounded-xl border bg-surface p-4", emphasis ? "border-brand" : "border-border")}>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 font-serif text-3xl font-bold">{value.toLocaleString()}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export default async function PrintSubscribersPage() {
  await requireAdmin("/admin/print-subscribers");
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("print_subscribers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);
  const rows = (data ?? []) as PrintSubscriberRow[];

  const upcoming = firstIssueForToday();
  const following = nextMonth(upcoming);
  const copiesUpcoming = rows.filter((r) => getsIssue(r, upcoming)).length;
  const copiesFollowing = rows.filter((r) => getsIssue(r, following)).length;
  const active = rows.filter((r) => ["active", "trialing", "past_due"].includes(r.status));
  const pastDue = rows.filter((r) => r.status === "past_due").length;
  const leaving = active.filter((r) => r.cancel_at_period_end).length;

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="kicker">Print edition</p>
          <h1 className="mt-1 font-serif text-3xl font-bold">Print subscribers</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Everyone who has paid for the print edition, with the address to mail
            it to. Updated automatically by Stripe when someone subscribes,
            changes their address, renews or cancels. Mailing addresses are
            personal data: keep downloaded lists safe and share them only with
            your printer or mail house.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {/* Plain links: the browser's own download handling is best. */}
          <a
            href={`/admin/print-subscribers/export?issue=${upcoming}`}
            download
            className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Mailing list for {issueLabel(upcoming)} (CSV)
          </a>
          <a
            href="/admin/print-subscribers/export?all=1"
            download
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Everyone, incl. cancelled (CSV)
          </a>
        </div>
      </header>

      {!isStripeConfigured && (
        <p className="mt-6 rounded-lg bg-amber-500/10 px-4 py-3 text-sm text-amber-800">
          Stripe isn&apos;t set up yet, so the Subscribe button on /subscribe reads
          &ldquo;Coming soon&rdquo;. See docs/STRIPE_SETUP.md for the three settings to add in Vercel.
        </p>
      )}
      {error && (
        <p className="mt-6 rounded-lg bg-brand/10 px-4 py-3 text-sm text-brand">
          Couldn&apos;t load subscribers: {error.message}
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Copies for ${issueLabel(upcoming)}`} value={copiesUpcoming} note="Next issue to mail" emphasis />
        <Stat label={`Copies for ${issueLabel(following)}`} value={copiesFollowing} note="So far" />
        <Stat label="Active subscribers" value={active.length} note={`Goal: 100 by February 2027`} />
        <Stat
          label="Need attention"
          value={pastDue + leaving}
          note={`${pastDue} payment problem${pastDue === 1 ? "" : "s"}, ${leaving} cancelling`}
        />
      </div>

      <section className="mt-10">
        <h2 className="font-serif text-lg font-bold">All print subscribers</h2>
        {rows.length > 0 ? (
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">Name</th>
                  <th scope="col" className="px-4 py-3 font-bold">Mailing address</th>
                  <th scope="col" className="px-4 py-3 font-bold">Email</th>
                  <th scope="col" className="px-4 py-3 font-bold">Status</th>
                  <th scope="col" className="px-4 py-3 font-bold">First issue</th>
                  <th scope="col" className="px-4 py-3 font-bold">Renews / ends</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3 font-medium">{r.name}</td>
                    <td className="px-4 py-3">
                      {r.address_line1}
                      {r.address_line2 && <><br />{r.address_line2}</>}
                      <br />
                      {r.city}, {r.state} {r.postal_code}
                    </td>
                    <td className="px-4 py-3 text-muted">{r.email}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", STATUS_STYLE[r.status] ?? "bg-surface-muted text-muted")}>
                        {STATUS_LABEL[r.status] ?? r.status}
                      </span>
                      {r.cancel_at_period_end && r.status !== "canceled" && (
                        <span className="mt-1 block text-xs text-muted">Cancelling</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{issueLabel(r.first_issue.slice(0, 7))}</td>
                    <td className="px-4 py-3 text-muted">
                      {r.current_period_end
                        ? `${r.cancel_at_period_end || r.status === "canceled" ? "Ends" : "Renews"} ${formatShortDate(r.current_period_end)}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted">
            No print subscribers yet. They appear here as soon as Stripe confirms a payment.
          </p>
        )}
      </section>
    </div>
  );
}
