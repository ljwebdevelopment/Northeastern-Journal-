// Dates are shown in Central time everywhere, whatever zone the server runs in.
//
// Run with `npm test`. The process is forced to UTC first, like a Vercel
// function, so a formatter that falls back to the machine's zone fails here
// the way it failed in production.
process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const dates = await import("../src/lib/dates.ts");
const {
  formatCalendarDay,
  formatDate,
  formatDateTime,
  formatMonthDay,
  formatMonthYear,
  formatShortDate,
  formatShortDateTime,
  formatTime,
  formatWeekdayDate,
  fromSiteInputValue,
  relativeTime,
  siteDateKey,
  siteYear,
  toIsoOffset,
  toSiteInputValue,
} = dates;

// The story from the bug report: published Friday, Dec. 11, 2026 at
// 11:21 p.m. Central, which is 05:21 on Saturday, Dec. 12 in UTC. Written the
// way Supabase returns a timestamptz, microseconds and all.
const PUBLISHED = "2026-12-12T05:21:00.123456+00:00";
const PUBLISHED_MS = Date.parse("2026-12-12T05:21:00.123Z");
// When the reader looked: about 11:30 p.m. Central the same night.
const READ_AT = Date.parse("2026-12-12T05:30:00Z");

const minutes = (n) => n * 60_000;
const hours = (n) => n * 3_600_000;

test("the process really is running in UTC", () => {
  // Without this, every check below could pass by accident on a laptop in
  // Oklahoma.
  assert.equal(new Date(PUBLISHED_MS).getDate(), 12);
});

test("a story published at 11:21 p.m. Central shows Dec. 11 everywhere", () => {
  // Masthead dateline, read at 11:30 p.m. that night.
  assert.equal(formatWeekdayDate(READ_AT), "Friday, December 11, 2026");
  // Bylines, article cards, section bands, author pages, newsletter archive.
  assert.equal(formatDate(PUBLISHED), "December 11, 2026");
  // Newsletter issue heading and announcement emails.
  assert.equal(formatWeekdayDate(PUBLISHED), "Friday, December 11, 2026");
  assert.equal(formatMonthDay(PUBLISHED), "Dec 11");
  // The "Updated" line under the byline, and the sign-off's time.
  assert.equal(formatDateTime(PUBLISHED), "December 11, 2026, 11:21 PM");
  assert.equal(formatTime(PUBLISHED), "11:21 PM");
  // Newsroom tables and the calendar.
  assert.equal(formatShortDate(PUBLISHED), "Dec 11, 2026");
  assert.equal(formatShortDateTime(PUBLISHED), "Dec 11, 2026, 11:21 PM");
  assert.equal(siteDateKey(PUBLISHED), "2026-12-11");
  assert.equal(formatMonthYear(PUBLISHED), "December 2026");
});

test("the Latest list: relative within a day, then the same date", () => {
  assert.equal(relativeTime(PUBLISHED, PUBLISHED_MS + 20_000), "just now");
  assert.equal(relativeTime(PUBLISHED, READ_AT), "9 minutes ago");
  assert.equal(relativeTime(PUBLISHED, PUBLISHED_MS + hours(13) + minutes(5)), "13 hours ago");
  assert.equal(relativeTime(PUBLISHED, PUBLISHED_MS + hours(23) + minutes(59)), "23 hours ago");
  // Past 24 hours, the date, which is still Dec. 11 and never Dec. 12.
  assert.equal(relativeTime(PUBLISHED, PUBLISHED_MS + hours(24)), "December 11, 2026");
  assert.equal(relativeTime(PUBLISHED, PUBLISHED_MS + hours(24 * 9)), "December 11, 2026");
});

test("machine-readable dates keep the exact instant, with an offset", () => {
  const iso = toIsoOffset(PUBLISHED);
  // <time dateTime>, JSON-LD datePublished, sitemap lastmod.
  assert.equal(iso, "2026-12-11T23:21:00-06:00");
  // Same moment as stored (to the second).
  assert.equal(Date.parse(iso), Math.floor(PUBLISHED_MS / 1000) * 1000);
  // Within HTML's datetime grammar: no microseconds, explicit offset.
  assert.match(iso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
  // The calendar date a crawler reads off it matches the page.
  assert.equal(iso.slice(0, 10), "2026-12-11");

  // RSS pubDate (RFC 822, GMT) and Atom <updated> (UTC) are the same instant.
  assert.equal(Date.parse(new Date(PUBLISHED).toUTCString()), Math.floor(PUBLISHED_MS / 1000) * 1000);
  assert.equal(Date.parse(new Date(PUBLISHED).toISOString()), PUBLISHED_MS);
});

test("daylight saving time uses the summer offset", () => {
  // 11:21 p.m. CDT on July 3 is 04:21 UTC on July 4.
  const july = "2026-07-04T04:21:00Z";
  assert.equal(formatDate(july), "July 3, 2026");
  assert.equal(toIsoOffset(july), "2026-07-03T23:21:00-05:00");
});

test("the newsroom enters times in Central and stores UTC", () => {
  assert.equal(fromSiteInputValue("2026-12-11T23:21"), "2026-12-12T05:21:00.000Z");
  assert.equal(toSiteInputValue(PUBLISHED), "2026-12-11T23:21");
  assert.equal(fromSiteInputValue("2026-07-03T23:21"), "2026-07-04T04:21:00.000Z");
  // 2:30 a.m. on the spring-forward night doesn't exist; it lands on 3:30 CDT.
  assert.equal(fromSiteInputValue("2026-03-08T02:30"), "2026-03-08T08:30:00.000Z");
  // Early morning after the change: the summer offset, not the winter one.
  assert.equal(fromSiteInputValue("2026-03-08T05:00"), "2026-03-08T10:00:00.000Z");
  // 1:30 a.m. on the fall-back night happens twice; the first (CDT) is used.
  assert.equal(fromSiteInputValue("2026-11-01T01:30"), "2026-11-01T06:30:00.000Z");
  assert.equal(fromSiteInputValue(""), "");
  assert.equal(fromSiteInputValue("not a date"), "");
});

test("the footer year turns over at midnight Central, not 6 p.m.", () => {
  assert.equal(siteYear("2027-01-01T03:00:00Z"), 2026);
  assert.equal(siteYear("2027-01-01T06:00:00Z"), 2027);
});

test("plain calendar days are not shifted by a zone", () => {
  // Postgres `date` values (analytics) name a day, not an instant.
  assert.equal(formatCalendarDay("2026-12-11"), "Dec 11, 2026");
});

test("bad input renders nothing rather than 'Invalid Date'", () => {
  assert.equal(formatDate("nope"), "");
  assert.equal(toIsoOffset("nope"), "");
  assert.equal(relativeTime("nope"), "");
});

// --- Guard -------------------------------------------------------------------

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const HELPER = join(SRC, "lib", "dates.ts");

function* sourceFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (/\.(ts|tsx)$/.test(name)) yield path;
  }
}

test("nothing formats a date outside the shared helper", () => {
  // These fall back to the machine's zone (UTC on the server, wherever the
  // laptop is in the browser) and are how the Dec. 12 byline happened.
  const banned = /\.toLocaleDateString\(|\.toLocaleTimeString\(|new Date\([^)]*\)\.toLocaleString\(/;
  const offenders = [];
  for (const file of sourceFiles(SRC)) {
    if (file === HELPER) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (banned.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(offenders, [], "Format dates with the helpers in src/lib/dates.ts");
});

import {
  addDays,
  formatWeekItemDate,
  formatWeekItemTime,
  formatWeekItemWhen,
  parseWeekItemInput,
  upcomingWeekItems,
} from "../src/lib/content/week-items.ts";

test("week item dates and times read AP style", () => {
  assert.equal(formatWeekItemDate("2026-12-15"), "Dec. 15");
  assert.equal(formatWeekItemDate("2027-03-02"), "March 2");
  assert.equal(formatWeekItemDate("2027-09-30"), "Sept. 30");
  assert.equal(formatWeekItemTime("17:30:00"), "5:30 p.m.");
  assert.equal(formatWeekItemTime("18:00"), "6 p.m.");
  assert.equal(formatWeekItemTime("09:05"), "9:05 a.m.");
  assert.equal(formatWeekItemTime("12:00"), "noon");
  assert.equal(formatWeekItemTime("00:00"), "midnight");
  assert.equal(formatWeekItemTime(null), "");
  assert.equal(formatWeekItemWhen({ date: "2026-12-15", time: "17:30" }), "Dec. 15, 5:30 p.m.");
  assert.equal(formatWeekItemWhen({ date: "2026-12-15", time: null }), "Dec. 15");
});

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-28", 6), "2027-01-03");
  assert.equal(addDays("2027-03-07", 1), "2027-03-08");
});

test("week items: visible, today through six days ahead, in order, at most five", () => {
  const item = (id, date, time = null, hidden = false) => ({ id, date, time, text: id, location: null, url: null, hidden });
  const items = [
    item("past", "2026-12-11"),
    item("today-evening", "2026-12-12", "18:00"),
    item("today-allday", "2026-12-12"),
    item("today-morning", "2026-12-12", "09:00"),
    item("hidden", "2026-12-13", null, true),
    item("d", "2026-12-15"),
    item("c", "2026-12-14"),
    item("last", "2026-12-18"),
    item("too-far", "2026-12-19"),
  ];
  const out = upcomingWeekItems(items, "2026-12-12", 7, 5).map((i) => i.id);
  assert.deepEqual(out, ["today-allday", "today-morning", "today-evening", "c", "d"]);
  assert.deepEqual(upcomingWeekItems(items, "2026-12-18", 7, 5).map((i) => i.id), ["last", "too-far"]);
  assert.deepEqual(upcomingWeekItems([item("past", "2026-12-11")], "2026-12-12", 7, 5), []);
});

test("week item input: checks date, time, text, location and link", () => {
  assert.deepEqual(
    parseWeekItemInput({ date: "2026-12-15", time: "", text: "  Sign-up   deadline ", location: " ", url: "" }),
    { ok: true, date: "2026-12-15", time: null, text: "Sign-up deadline", location: null, url: null }
  );
  const full = parseWeekItemInput({ date: "2026-12-15", time: "17:30", text: "Council", location: "City Hall", url: "healthcare.gov" });
  assert.equal(full.time, "17:30");
  assert.equal(full.location, "City Hall");
  assert.equal(full.url, "https://healthcare.gov");
  assert.equal(parseWeekItemInput({ date: "2026-12-15", text: "x", url: "/article/a/b" }).url, "/article/a/b");
  assert.equal(parseWeekItemInput({ date: "2026-02-30", text: "x" }).ok, false);
  assert.equal(parseWeekItemInput({ date: "", text: "x" }).ok, false);
  assert.equal(parseWeekItemInput({ date: "2026-12-15", time: "25:00", text: "x" }).ok, false);
  assert.equal(parseWeekItemInput({ date: "2026-12-15", text: "   " }).ok, false);
  assert.equal(parseWeekItemInput({ date: "2026-12-15", text: "x".repeat(81) }).ok, false);
  assert.equal(parseWeekItemInput({ date: "2026-12-15", text: "x", location: "y".repeat(81) }).ok, false);
  assert.equal(parseWeekItemInput({ date: "2026-12-15", text: "x", url: "not a link" }).ok, false);
});
