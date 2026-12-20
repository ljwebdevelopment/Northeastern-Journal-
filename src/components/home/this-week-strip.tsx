import Link from "next/link";
import { formatWeekItemWhen, type WeekItem } from "@/lib/content/week-items";

/**
 * "This Week in Northeastern Oklahoma": public meetings, deadlines and
 * events, managed in /admin/this-week. Renders nothing when there are no
 * items.
 *
 * Laid out by its own width (a container query), not the window's, so the
 * newsroom preview at phone width looks exactly like a phone: narrow, the
 * items scroll sideways as cards; 56rem and wider, they share one row.
 */
export function ThisWeekStrip({
  items,
  className,
  headingId = "home-this-week",
}: {
  items: WeekItem[];
  className?: string;
  /** Unique per page; the newsroom preview shows the strip twice. */
  headingId?: string;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className={`@container ${className ?? ""}`}>
      <div className="border-y border-border py-3 @4xl:flex @4xl:items-baseline @4xl:gap-6">
        <h2
          id={headingId}
          className="shrink-0 font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-accent"
        >
          This Week in Northeastern Oklahoma
        </h2>
        <ul className="-mx-5 mt-2 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 @4xl:mx-0 @4xl:mt-0 @4xl:snap-none @4xl:gap-0 @4xl:overflow-visible @4xl:px-0 @4xl:pb-0">
          {items.map((item) => {
            const body = (
              <>
                <time
                  dateTime={item.time ? `${item.date}T${item.time}` : item.date}
                  className="font-semibold text-foreground"
                >
                  {formatWeekItemWhen(item)}
                </time>
                <span aria-hidden="true"> — </span>
                <span className="sr-only">: </span>
                {item.text}
                {/* The venue sits on its own line; the separator keeps title and
                    venue apart when the strip is read as text or by a screen
                    reader, where the line break doesn't show. */}
                {item.location && (
                  <>
                    <span className="sr-only"> · </span>
                    <span className="mt-0.5 block text-xs">{item.location}</span>
                  </>
                )}
              </>
            );
            return (
              <li
                key={item.id}
                className="relative w-[16rem] shrink-0 snap-start rounded-lg border border-border px-3 py-2 text-sm leading-snug text-muted @4xl:w-auto @4xl:flex-1 @4xl:rounded-none @4xl:border-0 @4xl:border-l @4xl:px-4 @4xl:py-0 @4xl:first:border-l-0 @4xl:first:pl-0"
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
      </div>
    </section>
  );
}
