"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  ["/admin/finances", "Overview"],
  ["/admin/finances/transactions", "Transactions"],
  ["/admin/finances/settings", "Repeating and categories"],
  ["/admin/finances/stripe", "Stripe"],
] as const;

export function FinanceTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Finances" className="mt-6 flex gap-5 overflow-x-auto border-b border-border">
      {TABS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className={cn(
            "-mb-px flex min-h-11 shrink-0 items-center border-b-2 text-sm font-semibold",
            pathname === href ? "border-brand text-brand" : "border-transparent text-foreground/75 hover:text-foreground"
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
