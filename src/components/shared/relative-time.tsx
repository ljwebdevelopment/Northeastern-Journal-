"use client";

import { useSyncExternalStore } from "react";
import { formatDate, relativeTime, toIsoOffset, type DateInput } from "@/lib/dates";

/*
 * One shared clock for every relative timestamp on the page, read through
 * `useSyncExternalStore`.
 *
 * The server snapshot is null, so the server (and any cached HTML) renders
 * the stable absolute date, never "5 minutes ago", which would be stale the
 * moment the page is cached. The browser then swaps in the relative age and
 * keeps it current while the page is open.
 */
let clientNow = 0;
const TICK_MS = 30_000;

function subscribe(onChange: () => void) {
  const id = window.setInterval(() => {
    clientNow = Date.now();
    onChange();
  }, TICK_MS);
  return () => window.clearInterval(id);
}

function getSnapshot() {
  if (!clientNow) clientNow = Date.now();
  return clientNow;
}

const getServerSnapshot = () => null;

/** The current time in the browser, or null during server rendering. */
export function useClientNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * "13 hours ago" in the browser; the Central-time date on the server and
 * past 24 hours.
 */
export function RelativeTime({ value, className }: { value: DateInput; className?: string }) {
  const now = useClientNow();
  return (
    <time dateTime={toIsoOffset(value)} className={className}>
      {now === null ? formatDate(value) : relativeTime(value, now)}
    </time>
  );
}
