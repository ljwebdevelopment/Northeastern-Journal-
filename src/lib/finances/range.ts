/** Date ranges for the Finances pages. All days are Central Time calendar days, "2027-03-31". */

export const PRESETS = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "this-year", label: "This year" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
] as const;
export type Preset = (typeof PRESETS)[number]["id"];

export interface DateRange {
  preset: Preset;
  /** Null means no limit. */
  from: string | null;
  to: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function isDay(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text) || text < "2000-01-01") return false;
  const date = new Date(`${text}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const wholeMonth = (year: number, month: number) => ({
  from: `${year}-${pad(month)}-01`,
  to: `${year}-${pad(month)}-${pad(lastDay(year, month))}`,
});

/** Reads ?range=…&from=…&to=… . Anything unusable falls back to this month. */
export function readRange(params: { range?: string; from?: string; to?: string }, today: string): DateRange {
  const [year, month] = today.split("-").map(Number);
  switch (params.range) {
    case "last-month":
      return { preset: "last-month", ...(month === 1 ? wholeMonth(year - 1, 12) : wholeMonth(year, month - 1)) };
    case "this-year":
      return { preset: "this-year", from: `${year}-01-01`, to: `${year}-12-31` };
    case "all":
      return { preset: "all", from: null, to: null };
    case "custom": {
      let from = isDay(params.from) ? params.from : null;
      let to = isDay(params.to) ? params.to : null;
      if (from && to && from > to) [from, to] = [to, from];
      return { preset: "custom", from, to };
    }
    default:
      return { preset: "this-month", ...wholeMonth(year, month) };
  }
}

export function rangeQuery(range: DateRange): string {
  const query = new URLSearchParams({ range: range.preset });
  if (range.preset === "custom") {
    if (range.from) query.set("from", range.from);
    if (range.to) query.set("to", range.to);
  }
  return query.toString();
}

/** "2026-11", "2026-12", "2027-01": every month from the first to the last, gaps included. */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number);
  for (let key = first; key <= last; key = `${year}-${pad(month)}`) {
    months.push(key);
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
  }
  return months;
}
