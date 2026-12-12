/**
 * "This Week in Northeastern Oklahoma": which items show, how they read, and
 * what an editor may enter. Dates are plain calendar days ("2026-12-15") and
 * times are wall-clock times ("17:30"), both in Oklahoma time.
 * No "@/" imports, so the tests can load this file directly.
 */

export interface WeekItem {
  id: string;
  /** "2026-12-15" */
  date: string;
  /** "17:30", or null for an all-day item. */
  time: string | null;
  text: string;
  location: string | null;
  url: string | null;
  /** Off the homepage without being deleted. */
  hidden: boolean;
}

export const WEEK_ITEM_TEXT_MAX = 80;
export const WEEK_ITEM_LOCATION_MAX = 80;

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::\d{2})?$/;

/** "17:30:00" from Postgres or "17:30" from a form → "17:30"; anything else → null. */
export function normalizeTime(value: string | null | undefined): string | null {
  const m = TIME.exec((value ?? "").trim());
  return m ? `${m[1]}:${m[2]}` : null;
}

/** "2026-12-15" plus n days, as a date key. Calendar math in UTC, so no DST. */
export function addDays(dateKey: string, days: number): string {
  const m = DATE_KEY.exec(dateKey);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days));
  return d.toISOString().slice(0, 10);
}

/** By date, then all-day items before timed ones, then by time, then text. */
export function compareWeekItems(a: WeekItem, b: WeekItem): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.time ?? "").localeCompare(b.time ?? "") ||
    a.text.localeCompare(b.text)
  );
}

/**
 * What the homepage shows: visible items dated today through `days - 1`
 * days ahead, in order, at most `max`. Past items drop off the day after
 * their date.
 */
export function upcomingWeekItems<T extends WeekItem>(
  items: readonly T[],
  todayKey: string,
  days: number,
  max: number
): T[] {
  const last = addDays(todayKey, days - 1);
  return items
    .filter((i) => !i.hidden && i.date >= todayKey && i.date <= last)
    .sort(compareWeekItems)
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

/** AP style: "17:30" → "5:30 p.m.", "18:00" → "6 p.m.", "12:00" → "noon". */
export function formatWeekItemTime(time: string | null): string {
  const t = normalizeTime(time);
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (m === 0 && h === 12) return "noon";
  if (m === 0 && h === 0) return "midnight";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
}

/** "Dec. 15, 5:30 p.m." or "Dec. 15". */
export function formatWeekItemWhen(item: Pick<WeekItem, "date" | "time">): string {
  const time = formatWeekItemTime(item.time);
  return time ? `${formatWeekItemDate(item.date)}, ${time}` : formatWeekItemDate(item.date);
}

export type WeekItemInput =
  | {
      ok: true;
      date: string;
      time: string | null;
      text: string;
      location: string | null;
      url: string | null;
    }
  | { ok: false; error: string };

const squash = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * Checks an editor's entry. A link may be a full URL or a path on this site
 * ("/article/…"); a bare "example.com" gets https:// added.
 */
export function parseWeekItemInput(raw: {
  date?: string;
  time?: string;
  text?: string;
  location?: string;
  url?: string;
}): WeekItemInput {
  const date = (raw.date ?? "").trim();
  if (!DATE_KEY.test(date) || addDays(date, 0) !== date) return { ok: false, error: "Choose a date." };

  const rawTime = (raw.time ?? "").trim();
  const time = normalizeTime(rawTime);
  if (rawTime && !time) return { ok: false, error: "That time doesn't look right." };

  const text = squash(raw.text);
  if (!text) return { ok: false, error: "Write the item's text." };
  if (text.length > WEEK_ITEM_TEXT_MAX) {
    return { ok: false, error: `Keep the text to ${WEEK_ITEM_TEXT_MAX} characters.` };
  }

  const location = squash(raw.location) || null;
  if (location && location.length > WEEK_ITEM_LOCATION_MAX) {
    return { ok: false, error: `Keep the location to ${WEEK_ITEM_LOCATION_MAX} characters.` };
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
  return { ok: true, date, time, text, location, url };
}
