import Link from "next/link";
import { requireStaff } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/site-config";
import { siteDateKey } from "@/lib/dates";
import {
  WEEK_ITEM_MAX_LENGTH,
  addDays,
  formatWeekItemDate,
  upcomingWeekItems,
  type WeekItem,
} from "@/lib/content/week-items";
import { inputClasses } from "@/components/admin/profile-fields";
import { deleteWeekItem, saveWeekItem } from "./actions";

export const metadata = { title: "This Week" };

/** How far back past items stay listed here, so a typo'd date can be fixed. */
const PAST_DAYS_LISTED = 14;

export default async function ThisWeekAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string; saved?: string; deleted?: string; error?: string }>;
}) {
  await requireStaff("/admin/this-week");
  const params = await searchParams;
  const { thisWeekDays, thisWeekMax } = siteConfig.homepage;

  const today = siteDateKey(new Date());
  const supabase = await createServerSupabase();
  const { data, error } = (await supabase
    ?.from("week_items")
    .select("id, item_date, text, url")
    .gte("item_date", addDays(today, -PAST_DAYS_LISTED))
    .order("item_date")) ?? { data: [], error: null };

  const items: WeekItem[] = (data ?? []).map((r) => ({
    id: r.id,
    date: r.item_date,
    text: r.text,
    url: r.url,
  }));
  const live = new Set(upcomingWeekItems(items, today, thisWeekDays, thisWeekMax).map((i) => i.id));
  const lastShown = addDays(today, thisWeekDays - 1);

  const status = (item: WeekItem) => {
    if (live.has(item.id)) return { label: "On the homepage", tone: "text-green-700 dark:text-green-400" };
    if (item.date < today) return { label: "Past, no longer shown", tone: "text-muted" };
    if (item.date > lastShown) {
      return {
        label: `Shows from ${formatWeekItemDate(addDays(item.date, -(thisWeekDays - 1)))}`,
        tone: "text-muted",
      };
    }
    return { label: `Waiting: the strip shows ${thisWeekMax} at most`, tone: "text-amber-700 dark:text-amber-400" };
  };

  const notice = params.error
    ? { text: params.error, tone: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400" }
    : params.added
      ? { text: "Item added.", tone: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400" }
      : params.saved
        ? { text: "Item saved.", tone: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400" }
        : params.deleted
          ? { text: "Item deleted.", tone: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400" }
          : null;

  return (
    <div className="mx-auto max-w-3xl">
      <header>
        <p className="kicker">Homepage</p>
        <h1 className="mt-1 font-serif text-3xl font-bold">This Week in Northeastern Oklahoma</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          Short dated items for the strip above the lead story: public meetings,
          deadlines, events. The homepage shows up to {thisWeekMax} items dated
          from today through the next {thisWeekDays - 1} days, soonest first.
          Each one drops off after its date, Oklahoma time. With nothing
          upcoming, the strip doesn&apos;t appear. <Link href="/" className="underline">View the homepage</Link>
        </p>
      </header>

      {notice && (
        <p role="status" className={`mt-6 rounded-lg border px-4 py-3 text-sm ${notice.tone}`}>
          {notice.text}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          Couldn&apos;t load items. If this is new, migration 0025 may not have been run yet.
        </p>
      )}

      <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
        <h2 className="font-serif text-xl font-bold">Add an item</h2>
        <ItemForm />
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-xl font-bold">Items</h2>
        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No items yet.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {items.map((item) => {
              const s = status(item);
              return (
                <li key={item.id} className="rounded-2xl border border-border bg-surface p-5">
                  <p className={`text-xs font-semibold uppercase tracking-wide ${s.tone}`}>
                    {formatWeekItemDate(item.date)} · {s.label}
                  </p>
                  <ItemForm item={item} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function ItemForm({ item }: { item?: WeekItem }) {
  const key = item?.id ?? "new";
  return (
    <form action={saveWeekItem} className="mt-4 grid gap-4 sm:grid-cols-[10rem_1fr]">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div>
        <label htmlFor={`date-${key}`} className="text-sm font-semibold">
          Date
        </label>
        <input
          id={`date-${key}`}
          name="date"
          type="date"
          required
          defaultValue={item?.date}
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>
      <div>
        <label htmlFor={`text-${key}`} className="text-sm font-semibold">
          Text
        </label>
        <input
          id={`text-${key}`}
          name="text"
          type="text"
          required
          maxLength={WEEK_ITEM_MAX_LENGTH}
          defaultValue={item?.text}
          placeholder="Health insurance sign-up deadline for Jan. 1 coverage"
          className={`mt-1.5 ${inputClasses}`}
        />
        <p className="mt-1 text-xs text-muted">
          Up to {WEEK_ITEM_MAX_LENGTH} characters. The date is shown in front of it.
        </p>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`url-${key}`} className="text-sm font-semibold">
          Link <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id={`url-${key}`}
          name="url"
          type="text"
          inputMode="url"
          defaultValue={item?.url ?? ""}
          placeholder="https://… or /article/…"
          className={`mt-1.5 ${inputClasses}`}
        />
      </div>
      <div className="flex gap-3 sm:col-span-2">
        <button
          type="submit"
          className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-foreground hover:opacity-90"
        >
          {item ? "Save" : "Add item"}
        </button>
        {item && (
          <button
            type="submit"
            formAction={deleteWeekItem}
            formNoValidate
            className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-muted hover:border-red-400 hover:text-red-600"
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
