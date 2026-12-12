import Link from "next/link";
import { requireStaff } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/site-config";
import { siteDateKey } from "@/lib/dates";
import { getArticles } from "@/lib/content/api";
import {
  addDays,
  compareWeekItems,
  formatWeekItemDate,
  normalizeTime,
  upcomingWeekItems,
  type WeekItem,
} from "@/lib/content/week-items";
import { ThisWeekStrip } from "@/components/home/this-week-strip";
import { WeekItemForm, WeekItemRow, type ArticleOption } from "@/components/admin/week-item-form";

export const metadata = { title: "This Week" };

/** Past items listed, newest first. Older ones stay in the database. */
const PAST_LISTED = 50;

const NOTICES: Record<string, string> = {
  added: "Event added.",
  saved: "Changes saved.",
  hidden: "Hidden. It's off the homepage but kept here.",
  shown: "It's back on the homepage if its date is in range.",
  deleted: "Deleted.",
};

const OK_TONE = "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400";
const ERROR_TONE = "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400";

export default async function ThisWeekAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireStaff("/admin/this-week");
  const params = await searchParams;
  const { thisWeekDays, thisWeekMax } = siteConfig.homepage;
  const today = siteDateKey(new Date());

  const supabase = await createServerSupabase();
  const columns = "id, item_date, item_time, text, location, url, is_hidden";
  const [upcomingRes, pastRes, published] = await Promise.all([
    supabase?.from("week_items").select(columns).gte("item_date", today).order("item_date"),
    supabase
      ?.from("week_items")
      .select(columns)
      .lt("item_date", today)
      .order("item_date", { ascending: false })
      .limit(PAST_LISTED),
    getArticles(),
  ]);

  type Row = NonNullable<NonNullable<typeof upcomingRes>["data"]>[number];
  const toItem = (r: Row): WeekItem => ({
    id: r.id,
    date: r.item_date,
    time: normalizeTime(r.item_time),
    text: r.text,
    location: r.location,
    url: r.url,
    hidden: r.is_hidden,
  });
  const upcoming = (upcomingRes?.data ?? []).map(toItem).sort(compareWeekItems);
  const past = (pastRes?.data ?? []).map(toItem);
  const loadError = upcomingRes?.error ?? pastRes?.error;

  const articles: ArticleOption[] = published.map((a) => ({
    title: a.title,
    href: `/article/${a.category}/${a.slug}`,
  }));

  const onHomepage = upcomingWeekItems(upcoming, today, thisWeekDays, thisWeekMax);
  const live = new Set(onHomepage.map((i) => i.id));
  const lastShown = addDays(today, thisWeekDays - 1);

  const status = (item: WeekItem) => {
    if (item.hidden) return { label: "Hidden", tone: "text-muted" };
    if (live.has(item.id)) return { label: "On the homepage", tone: "text-green-700 dark:text-green-400" };
    if (item.date > lastShown) {
      return {
        label: `Appears ${formatWeekItemDate(addDays(item.date, -(thisWeekDays - 1)))}`,
        tone: "text-muted",
      };
    }
    return {
      label: `Waiting: the strip shows ${thisWeekMax} at most`,
      tone: "text-amber-700 dark:text-amber-400",
    };
  };

  const noticeKey = Object.keys(NOTICES).find((k) => params[k]);
  const notice = params.error
    ? { text: params.error, tone: ERROR_TONE }
    : noticeKey
      ? { text: NOTICES[noticeKey], tone: OK_TONE }
      : null;

  return (
    <div className="mx-auto max-w-5xl">
      <header>
        <p className="kicker">Homepage</p>
        <h1 className="mt-1 font-serif text-3xl font-bold">This Week</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Public meetings, deadlines and events for the &ldquo;This Week in
          Northeastern Oklahoma&rdquo; strip above the lead story. The homepage
          shows up to {thisWeekMax} items dated from today through the{" "}
          {`next ${thisWeekDays - 1} days`}, soonest first. Each one drops off after its
          date, Oklahoma time. With nothing to show, the strip doesn&apos;t
          appear. <Link href="/" className="underline">View the homepage</Link>
        </p>
      </header>

      {notice && (
        <p role="status" className={`mt-6 rounded-lg border px-4 py-3 text-sm ${notice.tone}`}>
          {notice.text}
        </p>
      )}
      {loadError && (
        <p role="alert" className={`mt-6 rounded-lg border px-4 py-3 text-sm ${ERROR_TONE}`}>
          Couldn&apos;t load items. Please reload the page.
        </p>
      )}

      {/* ---- Preview ---------------------------------------------------- */}
      <section className="mt-8" aria-labelledby="preview-heading">
        <h2 id="preview-heading" className="font-serif text-xl font-bold">
          Homepage preview
        </h2>
        {onHomepage.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
            Nothing to show this week, so the strip is hidden on the homepage.
          </p>
        ) : (
          <div className="mt-3 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Desktop</p>
              <div className="mt-1.5 overflow-x-auto rounded-xl border border-border bg-background">
                <div className="w-[60rem] px-8 py-4">
                  <ThisWeekStrip items={onHomepage} headingId="preview-desktop" />
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Phone (swipe sideways)</p>
              <div className="mt-1.5 w-[375px] max-w-full overflow-hidden rounded-xl border border-border bg-background">
                <div className="px-5 py-4">
                  <ThisWeekStrip items={onHomepage} headingId="preview-phone" />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ---- Add ---------------------------------------------------------- */}
      <section className="mt-10 rounded-2xl border border-border bg-surface p-6" aria-labelledby="add-heading">
        <h2 id="add-heading" className="font-serif text-xl font-bold">
          Add event
        </h2>
        <div className="mt-4">
          <WeekItemForm articles={articles} />
        </div>
      </section>

      {/* ---- Upcoming ----------------------------------------------------- */}
      <section className="mt-10" aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="font-serif text-xl font-bold">
          Upcoming <span className="text-base font-normal text-muted">({upcoming.length})</span>
        </h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No upcoming events.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {upcoming.map((item) => (
              <WeekItemRow key={item.id} item={item} status={status(item)} articles={articles} />
            ))}
          </ul>
        )}
      </section>

      {/* ---- Past --------------------------------------------------------- */}
      {past.length > 0 && (
        <details className="group mt-10 rounded-2xl border border-border">
          <summary className="cursor-pointer list-none px-5 py-4 font-serif text-xl font-bold marker:hidden">
            <span className="mr-2 inline-block transition-transform group-open:rotate-90" aria-hidden="true">
              ›
            </span>
            Past <span className="text-base font-normal text-muted">({past.length})</span>
          </summary>
          <ul className="space-y-3 px-5 pb-5">
            {past.map((item) => (
              <WeekItemRow
                key={item.id}
                item={item}
                status={{ label: "Past, no longer shown", tone: "text-muted" }}
                articles={articles}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
