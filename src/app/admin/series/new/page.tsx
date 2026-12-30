import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth/roles";
import { SeriesForm } from "@/components/admin/series-form";

export const metadata = { title: "New Series" };
export const dynamic = "force-dynamic";

export default async function NewSeriesPage() {
  await requireStaff("/admin/series/new");
  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/admin/series"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-brand"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All series
      </Link>
      <h1 className="mb-6 mt-3 font-serif text-3xl font-bold">New series</h1>
      <SeriesForm />
    </div>
  );
}
