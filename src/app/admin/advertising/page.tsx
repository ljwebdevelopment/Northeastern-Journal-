import Link from "next/link";
import { ActionForm } from "@/components/admin/finances/action-form";
import { EntryFields } from "@/components/admin/finances/entry-fields";
import { addEntry } from "@/app/admin/finances/actions";
import { AD_SOURCES, SOURCE_LABEL } from "@/lib/finances/labels";
import { formatCents } from "@/lib/finances/money";
import { adsEnabled, missingAdsSetup } from "@/lib/ads/config";
import { AD_BUCKET, describeChoice } from "@/lib/ads/orders";
import { formatDollars, toAdChoice } from "@/lib/ads/pricing";
import { requireStaff } from "@/lib/auth/roles";
import { isSectionSlug } from "@/lib/content/sections";
import { formatCalendarDay, formatShortDate } from "@/lib/dates";
import { createAdminSupabase, createServerSupabase } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/supabase/env";
import type { AdOrderRow, CategoryRow } from "@/lib/supabase/types";
import { todayKey } from "@/lib/print/today";
import { reviewAd, saveSponsor } from "./actions";

export const metadata = { title: "Advertising" };
export const dynamic = "force-dynamic";

const REVIEW_LABEL: Record<AdOrderRow["review_status"], string> = {
  pending_review: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};

const SAVED: Record<string, string> = {
  approved: "Ad approved.",
  rejected: "Ad rejected. It won't run. Cancel or refund the plan in Stripe.",
  pending_review: "Moved back to pending review.",
  sponsor: "Sponsor saved.",
  payment: "Payment recorded. It's in Finances too.",
};

const button = "min-h-10 rounded-full border border-border px-4 text-sm font-semibold hover:border-brand hover:text-brand";
const input = "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

/** Links to private images, good for ten minutes. */
async function imageLinks(orders: AdOrderRow[]): Promise<Map<string, string>> {
  const paths = [...new Set(orders.flatMap((o) => [o.site_image_path, o.print_image_path]).filter((p): p is string => !!p))];
  if (paths.length === 0 || !hasServiceRole) return new Map();
  const { data } = await createAdminSupabase().storage.from(AD_BUCKET).createSignedUrls(paths, 600);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

function AdFile({ label, path, links }: { label: string; path: string | null; links: Map<string, string> }) {
  const url = path && links.get(path);
  if (!path) return null;
  if (!url) return <p className="text-sm text-muted">{label}: image unavailable</p>;
  return (
    <figure className="w-40">
      <a href={url} target="_blank" rel="noopener noreferrer" className="block rounded-lg border border-border bg-surface-muted p-1">
        {path.endsWith(".pdf") ? (
          <span className="flex h-32 items-center justify-center text-sm font-semibold underline">Open PDF</span>
        ) : (
          // A short-lived private link, so the image optimizer must not keep a copy.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`${label}, opens full size`} className="h-32 w-full object-contain" />
        )}
      </a>
      <figcaption className="mt-1 text-xs text-muted">{label}</figcaption>
    </figure>
  );
}

export default async function AdvertisingAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; entry?: string }>;
}) {
  const user = await requireStaff("/admin/advertising");
  const isAdmin = user.profile.role === "admin";
  const { saved, error, entry } = await searchParams;
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const [{ data: orderData, error: orderError }, { data: categoryData }] = await Promise.all([
    supabase.from("ad_orders").select("*").neq("payment_status", "unpaid").order("created_at", { ascending: false }).limit(500),
    supabase.from("categories").select("*").order("sort_order"),
  ]);
  // The ledger itself, so a payment recorded here exists once. Editors get nothing back from it.
  const { data: handPayments } = isAdmin
    ? await supabase.from("finance_entries").select("id, occurred_on, amount_cents, source, counterparty")
        .eq("origin", "ads_page").is("voided_at", null).order("occurred_on", { ascending: false }).limit(20)
    : { data: null };
  const orders = (orderData ?? []) as AdOrderRow[];
  const sections = ((categoryData ?? []) as CategoryRow[]).filter((c) => isSectionSlug(c.slug));
  const links = await imageLinks(orders);
  const missing = missingAdsSetup();

  return (
    <div>
      <header>
        <p className="kicker">Advertising</p>
        <h1 className="mt-2 font-serif text-3xl font-bold">Ads and sponsors</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Paid ads wait here until an editor approves them. Approved site ads start showing on stories;
          print ads are yours to place in the paper.
        </p>
      </header>

      {saved && SAVED[saved] && <p role="status" className="mt-6 rounded-xl border border-border bg-surface px-4 py-3 text-sm">{SAVED[saved]}</p>}
      {error && <p role="alert" className="mt-6 rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand">{error}</p>}

      {missing.length > 0 && (
        <section className="mt-6 rounded-xl border border-border bg-surface p-5 text-sm">
          <h2 className="font-semibold">
            {adsEnabled ? "Online checkout is closed: setup isn't finished" : "Online checkout is off"}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
            {missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
          <p className="mt-2 text-muted">Steps are in docs/ADS_SETUP.md.</p>
        </section>
      )}

      <section className="mt-10">
        <h2 className="font-serif text-xl font-bold">Ad orders</h2>
        {orderError && <p className="mt-3 text-sm text-brand">Couldn&apos;t load orders. Has migration 0035 been run?</p>}
        {!orderError && orders.length === 0 && <p className="mt-3 text-sm text-muted">No paid ads yet.</p>}
        <ul className="mt-4 space-y-4">
          {orders.map((o) => {
            const choice = toAdChoice(o.placement, o.print_size, o.billing);
            return (
              <li key={o.id} className="rounded-xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="text-sm">
                    <h3 className="font-serif text-lg font-bold">{o.business_name}</h3>
                    <p>{choice ? describeChoice(choice) : o.placement}: {formatDollars(o.amount_cents / 100)}</p>
                    <p className="text-muted">
                      {o.contact_name}, {o.email}{o.phone && `, ${o.phone}`}
                    </p>
                    {o.website_url && (
                      <p className="break-all text-muted">
                        Links to <a href={o.website_url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{o.website_url}</a>
                      </p>
                    )}
                    <p className="mt-2">
                      <strong>{REVIEW_LABEL[o.review_status]}</strong>
                      <span className="text-muted">
                        {" · "}{o.payment_status === "paid" ? "Paid" : "Payment processing"}
                        {o.subscription_status && ` · Plan ${o.subscription_status.replace("_", " ")}`}
                        {o.current_period_end && ` · ${o.cancel_at_period_end ? "Ends" : "Renews"} ${formatShortDate(o.current_period_end)}`}
                      </span>
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <AdFile label={o.site_image_path === o.print_image_path ? "Site and print" : "Site ad"} path={o.site_image_path} links={links} />
                    {o.print_image_path !== o.site_image_path && <AdFile label="Print ad" path={o.print_image_path} links={links} />}
                  </div>
                </div>
                {o.payment_status === "paid" && (
                  <form action={reviewAd} className="mt-4 flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={o.id} />
                    {(["approved", "rejected", "pending_review"] as const)
                      .filter((d) => d !== o.review_status)
                      .map((d) => (
                        <button key={d} name="decision" value={d} className={button}>
                          {d === "approved" ? "Approve" : d === "rejected" ? "Reject" : "Back to pending"}
                          <span className="sr-only"> {o.business_name}</span>
                        </button>
                      ))}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isAdmin && (
        <section id="record-payment" className="mt-12 scroll-mt-6">
          <h2 className="font-serif text-xl font-bold">Ads paid by check or cash</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Record it here once. It appears in Finances by itself, so don&apos;t add it there too. Ads paid
            online are recorded from Stripe. Only administrators see this section.
          </p>
          <div className="mt-4 max-w-2xl rounded-xl border border-border bg-surface p-5">
            <ActionForm key={entry} action={addEntry} submit="Record payment" className="space-y-6">
              <input type="hidden" name="id" value={crypto.randomUUID()} />
              <input type="hidden" name="kind" value="income" />
              <input type="hidden" name="from" value="ads" />
              <EntryFields kind="income" today={todayKey()} sources={AD_SOURCES} />
            </ActionForm>
          </div>
          {handPayments && handPayments.length > 0 && (
            <ul className="mt-4 max-w-2xl divide-y divide-border rounded-xl border border-border bg-surface text-sm">
              {handPayments.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/finances/${p.id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-surface-muted">
                    <span>{p.counterparty}<span className="text-muted"> · {formatCalendarDay(p.occurred_on)} · {p.source && SOURCE_LABEL[p.source]}</span></span>
                    <span className="font-semibold tabular-nums">{formatCents(p.amount_cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-serif text-xl font-bold">Section sponsors</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Optional, and off unless you tick the box. Shows &ldquo;The Politics section is sponsored by…&rdquo;
          with a link at the top of that section. These aren&apos;t for sale on the Advertise page.
        </p>
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {sections.map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-surface p-5">
              <form action={saveSponsor}>
                <h3 className="font-semibold">{c.name}</h3>
                <input type="hidden" name="id" value={c.id} />
                <label className="mt-3 block text-sm">
                  Sponsor name
                  <input name="name" maxLength={120} defaultValue={c.sponsor_name ?? ""} className={input} />
                </label>
                <label className="mt-3 block text-sm">
                  Sponsor link
                  <input name="url" inputMode="url" defaultValue={c.sponsor_url ?? ""} className={input} />
                </label>
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="enabled" defaultChecked={c.sponsor_enabled === true} className="h-4 w-4 accent-brand" />
                  Show this sponsor
                </label>
                <button className={`mt-4 ${button}`}>Save<span className="sr-only"> {c.name} sponsor</span></button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
