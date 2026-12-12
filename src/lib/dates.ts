/**
 * Every date and time a reader sees, formatted in one place, in one zone.
 *
 * The Journal covers northeastern Oklahoma, so its clock is Central time.
 * Timestamps are stored in UTC (Postgres `timestamptz`) and only converted
 * here, at the moment they're shown. Never format a date with a bare
 * `toLocaleDateString()`: on Vercel the server runs in UTC, so a story
 * published at 11:21 p.m. Central on Dec. 11 would print as Dec. 12.
 *
 * Machine-readable output (`<time dateTime>`, JSON-LD, sitemaps) uses
 * `toIsoOffset`, the same instant written with the Central offset, so the
 * date a crawler sees matches the one on the page.
 *
 * This module has no imports, so plain Node can run it in tests
 * (`tests/dates.test.mjs`) as well as the server and the browser.
 */

export const SITE_TIME_ZONE = "America/Chicago";

export type DateInput = string | number | Date;

const LOCALE = "en-US";

function toDate(value: DateInput): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Intl formatters are expensive to build and these are hit on every card.
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: SITE_TIME_ZONE });
    formatters.set(key, f);
  }
  return f;
}

function format(value: DateInput, options: Intl.DateTimeFormatOptions): string {
  const date = toDate(value);
  return date ? formatter(options).format(date) : "";
}

// --- Reader-facing formats ---------------------------------------------------

/** "December 11, 2026": bylines, cards, archives. */
export const formatDate = (value: DateInput) =>
  format(value, { year: "numeric", month: "long", day: "numeric" });

/** "Friday, December 11, 2026": the masthead dateline and newsletter issues. */
export const formatWeekdayDate = (value: DateInput) =>
  format(value, { weekday: "long", year: "numeric", month: "long", day: "numeric" });

/** "Dec 11": compact lists in emails. */
export const formatMonthDay = (value: DateInput) =>
  format(value, { month: "short", day: "numeric" });

/** "December 2026". */
export const formatMonthYear = (value: DateInput) =>
  format(value, { month: "long", year: "numeric" });

/** "11:21 PM". */
export const formatTime = (value: DateInput) =>
  format(value, { hour: "numeric", minute: "2-digit" });

/*
 * Date + time strings are joined here rather than left to Intl, whose
 * separator varies by ICU version ("," in some, " at " in others). A
 * mismatch between the server's and the browser's would be a hydration error.
 */
const joinDateTime = (date: string, time: string) => (date && time ? `${date}, ${time}` : "");

/** "December 11, 2026, 11:21 PM": the "Updated" line, newsroom timestamps. */
export const formatDateTime = (value: DateInput) =>
  joinDateTime(formatDate(value), formatTime(value));

/** "Dec 11, 2026, 11:21 PM": dense newsroom tables. */
export const formatShortDateTime = (value: DateInput) =>
  joinDateTime(formatShortDate(value), formatTime(value));

/** "Dec 11, 2026": dense newsroom tables. */
export const formatShortDate = (value: DateInput) =>
  format(value, { year: "numeric", month: "short", day: "numeric" });

/**
 * A date-only value ("2026-12-11", a Postgres `date`) as "Dec 11, 2026".
 * It names a calendar day, not an instant, so it is never shifted by a zone.
 */
export function formatCalendarDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return "";
  // Noon UTC falls on the same calendar day in every US zone.
  return formatShortDate(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
}

/** The calendar year in Oklahoma, e.g. for the footer copyright. */
export function siteYear(value: DateInput = Date.now()): number {
  return siteParts(value)?.year ?? new Date().getUTCFullYear();
}

/** Past this, a relative age reads worse than a date. */
export const RELATIVE_TIME_LIMIT_MS = 24 * 60 * 60 * 1000;

/**
 * "just now", "5 minutes ago", "13 hours ago"; past 24 hours, the date.
 *
 * Depends on the current time, so it must never be baked into cached HTML.
 * Render it through `<RelativeTime>`, which computes it in the browser.
 */
export function relativeTime(value: DateInput, now: number = Date.now()): string {
  const date = toDate(value);
  if (!date) return "";

  const seconds = Math.round((now - date.getTime()) / 1000);
  // Slightly in the future (clock skew, a just-published story): "just now".
  if (seconds < 45) return "just now";
  if (seconds * 1000 >= RELATIVE_TIME_LIMIT_MS) return formatDate(date);

  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  if (seconds < 3600) return rtf.format(-Math.max(1, Math.floor(seconds / 60)), "minute");
  return rtf.format(-Math.max(1, Math.floor(seconds / 3600)), "hour");
}

// --- Machine-readable --------------------------------------------------------

interface SiteParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** Minutes east of UTC; -360 for CST, -300 for CDT. */
  offset: number;
}

const partsFormatter = () =>
  formatter({
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

function siteParts(value: DateInput): SiteParts | null {
  const date = toDate(value);
  if (!date) return null;
  const parts = partsFormatter().formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const p = {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return { ...p, offset: Math.round((wallAsUtc - wholeSeconds) / 60000) };
}

const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, "0");

/**
 * The instant as ISO 8601 with the Central offset:
 * "2026-12-11T23:21:00-06:00". For `<time dateTime>`, JSON-LD and sitemaps.
 *
 * Also normalizes Postgres's microsecond timestamps, which are valid ISO but
 * not a valid HTML `datetime` value (at most three fractional digits).
 * Returns "" for an unparseable input.
 */
export function toIsoOffset(value: DateInput): string {
  const p = siteParts(value);
  if (!p) return "";
  const sign = p.offset < 0 ? "-" : "+";
  const offset = `${sign}${pad(Math.trunc(p.offset / 60))}:${pad(p.offset % 60)}`;
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${offset}`;
}

/** "2026-12-11": the Oklahoma calendar day an instant falls on. */
export function siteDateKey(value: DateInput): string {
  const p = siteParts(value);
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : "";
}

// --- Newsroom date inputs ----------------------------------------------------

/**
 * A stored instant as a `datetime-local` value in Central time,
 * "2026-12-11T23:21". The newsroom enters times in the paper's zone,
 * wherever the editor's laptop happens to be.
 */
export function toSiteInputValue(value: DateInput | null | undefined): string {
  if (value == null || value === "") return "";
  const p = siteParts(value);
  return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}` : "";
}

/**
 * The reverse: a `datetime-local` value read as Central time, returned as a
 * UTC ISO string for storage. "" for a blank or malformed value.
 *
 * Handles daylight saving: the offset is taken at the target instant, not at
 * the moment of entry. A wall time that doesn't exist (the skipped hour in
 * March) resolves to the instant an hour later, like a clock would.
 */
export function fromSiteInputValue(local: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
  if (!m) return "";
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi, s || 0);
  const offsetAt = (instant: number) => (siteParts(instant)?.offset ?? 0) * 60000;
  // Guess with the offset in force near the wall time, then check the guess
  // against the offset at the instant it lands on. They differ only near a
  // daylight-saving change.
  const first = wallAsUtc - offsetAt(wallAsUtc);
  const second = wallAsUtc - offsetAt(first);
  let instant = first;
  if (second !== first) {
    // `second` is right if its own offset agrees with how it was computed.
    // If neither agrees, the wall time fell in the skipped spring hour:
    // take the later instant, so 2:30 a.m. becomes 3:30 a.m. CDT.
    instant = offsetAt(second) === offsetAt(first) ? second : Math.max(first, second);
  }
  return new Date(instant).toISOString();
}
