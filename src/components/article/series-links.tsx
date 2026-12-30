import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Article, Series, SeriesWithParts } from "@/lib/content/types";
import { neighbours, partLabel, seriesHref } from "@/lib/content/series";
import { cn } from "@/lib/utils";

/** "Part 1 of [Series Title]" above the headline, linked to the series. */
export function SeriesLabel({
  series,
  part,
  linked = true,
}: {
  series: Pick<Series, "slug" | "title" | "plannedParts">;
  part: number;
  /** Off in the draft preview: the series page may not exist yet. */
  linked?: boolean;
}) {
  const label = partLabel(part, series.plannedParts);
  // "Part 1 of 8 of Title" doesn't read, so a total gets a separator instead.
  const text = label.includes(" of ") ? `${label} · ${series.title}` : `${label} of ${series.title}`;
  return (
    <p className="mt-3 break-words text-sm font-semibold">
      {linked ? (
        <Link
          href={seriesHref(series.slug)}
          className="inline-block py-1 text-accent underline-offset-4 hover:underline"
        >
          {text}
        </Link>
      ) : (
        <span className="text-accent">{text}</span>
      )}
    </p>
  );
}

const articleHref = (a: Article) => `/article/${a.category}/${a.slug}`;

/** Previous and next parts, then the series' other published parts. */
export function SeriesLinks({ article, series }: { article: Article; series: SeriesWithParts }) {
  const { previous, next } = neighbours(article, series.parts);
  const others = series.parts.filter((a) => a.slug !== article.slug);
  if (others.length === 0) return null;

  return (
    <section
      data-print-hide
      aria-labelledby="series-heading"
      className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <p className="kicker">Series</p>
      <h2 id="series-heading" className="mt-1 font-serif text-xl font-bold">
        <Link href={seriesHref(series.slug)} className="hover:text-accent">
          {series.title}
        </Link>
      </h2>

      <nav aria-label="Previous and next in this series" className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
          { a: previous, label: "Previous", rel: "prev", Icon: ArrowLeft },
          { a: next, label: "Next", rel: "next", Icon: ArrowRight },
        ].map(({ a, label, rel, Icon }) =>
          a ? (
            <Link
              key={rel}
              rel={rel}
              href={articleHref(a)}
              className={cn(
                "group min-w-0 rounded-xl border border-border px-4 py-3 transition-colors hover:border-brand",
                rel === "next" && "sm:col-start-2 sm:text-right"
              )}
            >
              <span
                className={cn(
                  "flex items-center gap-1.5 text-xs font-semibold text-muted",
                  rel === "next" && "sm:flex-row-reverse"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {label}: Part {a.series!.part}
              </span>
              <span className="mt-1 block break-words font-serif font-bold leading-snug group-hover:text-brand">
                {a.title}
              </span>
            </Link>
          ) : null
        )}
      </nav>

      <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">
        Other parts
      </h3>
      <ul className="mt-2 divide-y divide-border">
        {others.map((a) => (
          <li key={a.slug}>
            <Link
              href={articleHref(a)}
              className="flex min-h-11 items-baseline gap-3 py-2.5 text-sm transition-colors hover:text-brand"
            >
              <span className="w-14 shrink-0 text-muted">Part {a.series!.part}</span>
              <span className="min-w-0 break-words font-medium">{a.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
