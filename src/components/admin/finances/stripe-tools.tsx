"use client";

import { useState, useTransition } from "react";
import { runStripe, type StripeResult } from "@/app/admin/finances/actions";
import { formatCalendarDay } from "@/lib/dates";
import { plainButton, primaryButton } from "./styles";

export function StripeTools({ connected }: { connected: boolean }) {
  const [running, start] = useTransition();
  const [result, setResult] = useState<StripeResult | null>(null);
  const run = (task: "import" | "check") => {
    setResult(null);
    start(async () => {
      try {
        setResult(await runStripe(task));
      } catch {
        setResult({ error: "That took too long or the connection dropped. Nothing was counted twice. Please try again." });
      }
    });
  };
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={!connected || running} onClick={() => run("check")} className={primaryButton}>Check against Stripe</button>
        <button type="button" disabled={!connected || running} onClick={() => run("import")} className={plainButton}>Import from Stripe</button>
      </div>
      <div aria-live="polite" className="mt-4 text-sm">
        {running && <p>Reading Stripe. This can take a minute…</p>}
        {result && "error" in result && <p className="text-brand">{result.error}</p>}
        {result && "imported" in result && (
          <p>Import finished. Added {result.imported.added.toLocaleString("en-US")}; {result.imported.already.toLocaleString("en-US")} were already here.</p>
        )}
        {result && "differences" in result && (
          result.differences.length === 0 ? (
            <p>Everything matches. Compared {result.checked.toLocaleString("en-US")} Stripe records, to the cent.</p>
          ) : (
            <>
              <p className="font-semibold">
                {result.differences.length.toLocaleString("en-US")} {result.differences.length === 1 ? "difference" : "differences"} found
                in {result.checked.toLocaleString("en-US")} Stripe records:
              </p>
              <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
                {result.differences.map((d, i) => (
                  <li key={`${d.id}-${i}`} className="p-3">
                    <p>{d.problem}</p>
                    <p className="mt-1 break-all text-xs text-muted">{formatCalendarDay(d.day)} · {d.id}</p>
                  </li>
                ))}
              </ul>
            </>
          )
        )}
      </div>
    </div>
  );
}
