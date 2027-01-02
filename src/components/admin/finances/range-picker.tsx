import Link from "next/link";
import { PRESETS, rangeQuery, type DateRange } from "@/lib/finances/range";
import { cn } from "@/lib/utils";
import { plainButton } from "./styles";

/** Date range: one-click presets, plus two dates for anything else. `keep` carries other filters along. */
export function RangePicker({ path, range, keep = {} }: { path: string; range: DateRange; keep?: Record<string, string> }) {
  const kept = Object.entries(keep).filter(([, v]) => v);
  const href = (preset: DateRange["preset"]) => {
    const query = new URLSearchParams(rangeQuery({ ...range, preset }));
    kept.forEach(([k, v]) => query.set(k, v));
    return `${path}?${query}`;
  };
  return (
    <div>
      <nav aria-label="Date range" className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <Link
            key={p.id}
            href={href(p.id)}
            scroll={false}
            aria-current={range.preset === p.id ? "true" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold",
              range.preset === p.id ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:border-brand"
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>
      {range.preset === "custom" && (
        <form action={path} className="mt-3 flex flex-wrap items-end gap-3">
          <input type="hidden" name="range" value="custom" />
          {kept.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {(["from", "to"] as const).map((key) => (
            <label key={key} className="text-sm font-semibold">
              {key === "from" ? "From" : "To"}
              <input type="date" name={key} min="2000-01-01" defaultValue={range[key] ?? ""} className="mt-1 block min-h-11 rounded-lg border border-border bg-background px-3 text-base sm:text-sm" />
            </label>
          ))}
          <button className={plainButton}>Show dates</button>
        </form>
      )}
    </div>
  );
}
