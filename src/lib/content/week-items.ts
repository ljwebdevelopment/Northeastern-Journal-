/**
 * "This Week in Northeastern Oklahoma": which items show, and how their
 * dates read. Dates are plain calendar days ("2026-12-15") in Oklahoma time.
 * No "@/" imports, so the tests can load this file directly.
 */

export interface WeekItem {
  id: string;
  /** "2026-12-15" */
  date: string;
  text: string;
  url: string | null;
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-15" plus n days, as a date key. Calendar math in UTC, so no DST. */
export function addDays(dateKey: string, days: number): string {
  const m = DATE_KEY.exec(dateKey);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days));
  return d.toISOString().slice(0, 10);
}

/**
 * Items dated today through `days - 1` days ahead, soonest first, at most
 * `max`. Past items drop off the day after their date.
 */
export function upcomingWeekItems<T extends WeekItem>(
  items: readonly T[],
  todayKey: string,
  days: number,
  max: number
): T[] {
  const last = addDays(todayKey, days - 1);
  return items
    .filter((i) => i.date >= todayKey && i.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text))
    .slice(0, max);
}

// AP style: short forms for long months, March through July spelled out.
const AP_MONTHS = [
  "Jan.", "Feb.", "March", "April", "May", "June",
  "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec.",
];

/** "2026-12-15" → "Dec. 15" */
export function formatWeekItemDate(dateKey: string): string {
  const m = DATE_KEY.exec(dateKey);
  if (!m) return "";
  return `${AP_MONTHS[+m[2] - 1]} ${+m[3]}`;
}

export const WEEK_ITEM_MAX_LENGTH = 140;

export type WeekItemInput =
  | { ok: true; date: string; text: string; url: string | null }
  | { ok: false; error: string };

/**
 * Checks an editor's entry. A link may be a full URL or a path on this site
 * ("/article/…"); a bare "example.com" gets https:// added.
 */
export function parseWeekItemInput(raw: { date?: string; text?: string; url?: string }): WeekItemInput {
  const date = (raw.date ?? "").trim();
  const m = DATE_KEY.exec(date);
  if (!m || addDays(date, 0) !== date) return { ok: false, error: "Choose a date." };

  const text = (raw.text ?? "").replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, error: "Write the item's text." };
  if (text.length > WEEK_ITEM_MAX_LENGTH) {
    return { ok: false, error: `Keep the text to ${WEEK_ITEM_MAX_LENGTH} characters.` };
  }

  let url: string | null = (raw.url ?? "").trim() || null;
  if (url && !/^(https?:\/\/|\/)/i.test(url)) url = `https://${url}`;
  if (url && !url.startsWith("/")) {
    try {
      const parsed = new URL(url);
      if (!parsed.hostname.includes(".")) return { ok: false, error: "That link doesn't look right." };
    } catch {
      return { ok: false, error: "That link doesn't look right." };
    }
  }
  return { ok: true, date, text, url };
}
