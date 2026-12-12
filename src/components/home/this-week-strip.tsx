import Link from "next/link";
import { formatWeekItemDate, type WeekItem } from "@/lib/content/week-items";

/**
 * "This Week in Northeastern Oklahoma": public meetings, deadlines and
 * events, managed in /admin/this-week. Renders nothing when there are no
 * upcoming items. Below `lg` the items scroll sideways as cards; from `lg` up they
 * share one row.
 */
export function ThisWeekStrip({ items }: { items: WeekItem[] }) {
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby="home-this-week"
      className="mb-6 border-y border-border py-3 lg:mb-8 lg:flex lg:items-baseline lg:gap-6"
    >
      <h2
        id="home-this-week"
        className="shrink-0 font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-accent"
      >
        This Week in Northeastern Oklahoma
      </h2>
      <ul className="-mx-5 mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 scroll-px-5 lg:mx-0 lg:mt-0 lg:snap-none lg:gap-0 lg:overflow-visible lg:px-0 lg:pb-0">
        {items.map((item) => {
          const date = formatWeekItemDate(item.date);
          const body = (
            <>
              <time dateTime={item.date} className="font-semibold text-foreground">
                {date}
              </time>
              <span aria-hidden="true"> — </span>
              <span className="sr-only">: </span>
              {item.text}
            </>
          );
          return (
            <li
              key={item.id}
              className="relative w-[16rem] shrink-0 snap-start rounded-lg border border-border px-3 py-2 text-sm leading-snug text-muted lg:w-auto lg:flex-1 lg:rounded-none lg:border-0 lg:border-l lg:px-4 lg:py-0 lg:first:border-l-0 lg:first:pl-0"
            >
              {item.url ? (
                <Link href={item.url} className="hover:text-accent hover:underline">
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
