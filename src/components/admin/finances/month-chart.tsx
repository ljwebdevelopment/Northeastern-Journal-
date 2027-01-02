"use client";

import { useState } from "react";
import { formatCents } from "@/lib/finances/money";
import { cn } from "@/lib/utils";

export interface ChartMonth {
  /** "Mar 2027" */
  label: string;
  income: number;
  expenses: number;
  profit: number;
}

const SERIES = [
  { key: "income", label: "Income", fill: "bg-[#257de0] dark:bg-[#338ced]" },
  { key: "expenses", label: "Expenses", fill: "bg-[#f47230] dark:bg-[#e76624]" },
  { key: "profit", label: "Profit", fill: "bg-[#00b894] dark:bg-[#00a888]" },
] as const;

/** A round number of dollars for the grid lines, in cents. */
function niceStep(span: number): number {
  const rough = Math.max(span / 4, 100);
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
}

/** Income, expenses and profit side by side for each month, on one dollar scale. The table below it has every figure. */
export function MonthChart({ months }: { months: ChartMonth[] }) {
  const [active, setActive] = useState(months.length - 1);
  const shown = months[Math.min(active, months.length - 1)];
  const values = months.flatMap((m) => [m.income, m.expenses, m.profit]);
  const step = niceStep(Math.max(0, ...values) - Math.min(0, ...values));
  const top = Math.max(step, Math.ceil(Math.max(0, ...values) / step) * step);
  const bottom = Math.floor(Math.min(0, ...values) / step) * step;
  const at = (v: number) => ((top - v) / (top - bottom)) * 100;
  const lines = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  const axis = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(Math.round(v / 100)).toLocaleString("en-US")}`;

  return (
    <figure>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm">
        <strong>{shown.label}</strong>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden="true" className={cn("h-3 w-3 rounded-sm", s.fill)} />
              {s.label} <span className="font-semibold tabular-nums">{formatCents(shown[s.key])}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex">
        <div aria-hidden="true" className="relative mb-7 mt-2 h-56 w-16 shrink-0 text-right text-xs text-muted">
          {lines.map((v) => (
            <span key={v} className="absolute right-2 -translate-y-1/2 tabular-nums" style={{ top: `${at(v)}%` }}>{axis(v)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto pt-2" tabIndex={0} role="group" aria-label="Month by month chart. The table below has the same figures.">
          <div className="relative flex h-63" style={{ minWidth: months.length * 52 }}>
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-56">
              {lines.map((v) => (
                <div key={v} className={cn("absolute inset-x-0 border-t", v === 0 ? "border-foreground/50" : "border-border")} style={{ top: `${at(v)}%` }} />
              ))}
            </div>
            {months.map((m, i) => (
              <div key={m.label} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} className={cn("relative flex-1", i === active && "bg-foreground/5")}>
                <div className="mx-auto flex h-56 w-11 justify-center gap-0.5">
                  {SERIES.map((s) => {
                    const v = m[s.key];
                    return (
                      <div key={s.key} className="relative w-3">
                        {v !== 0 && (
                          <div
                            className={cn("absolute inset-x-0 min-h-0.5", v > 0 ? "rounded-t" : "rounded-b", s.fill)}
                            style={{ top: `${at(Math.max(v, 0))}%`, height: `${at(Math.min(v, 0)) - at(Math.max(v, 0))}%` }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-1.5 whitespace-nowrap text-center text-[11px] text-muted">{m.label.replace(" 20", " ’")}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
