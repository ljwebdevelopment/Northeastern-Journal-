import { FinanceTabs } from "@/components/admin/finances/finance-tabs";
import { primaryButton, plainButton } from "@/components/admin/finances/styles";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/roles";

export const metadata = { title: "Finances" };

/** Administrators only. Each page checks too: a layout isn't re-run on every navigation. */
export default async function FinancesLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin("/admin/finances");
  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Administrators only</p>
          <h1 className="mt-1 font-serif text-3xl font-bold">Finances</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/finances/add?type=income" className={plainButton}>Add income</Link>
          <Link href="/admin/finances/add?type=expense" className={primaryButton}>Add expense</Link>
        </div>
      </header>
      <FinanceTabs />
      <div className="mt-6">{children}</div>
    </div>
  );
}
