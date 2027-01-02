import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { canHandleDonations } from "@/lib/donations/config";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Thank you for your donation",
  robots: { index: false, follow: false },
};

/** Where Stripe sends a donor after paying. The webhook confirms the donation, not this page. */
export default async function DonateThanksPage({ searchParams }: { searchParams: Promise<{ monthly?: string }> }) {
  if (!canHandleDonations) notFound();
  const monthly = (await searchParams).monthly === "1";
  return (
    <div className="content-container py-16">
      <div className="mx-auto max-w-xl text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-accent" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-4xl font-bold">Thank you for supporting the Journal</h1>
        <p className="mt-4 text-lg">Your donation helps pay for local reporting in northeastern Oklahoma. We&apos;re grateful for it.</p>
        <p className="mt-3 text-muted">
          We&apos;re emailing you a receipt{monthly && ", with a link to manage or cancel your monthly donation"}. Questions? Email{" "}
          <a href={`mailto:${siteConfig.contactEmail}`} className="font-semibold text-accent hover:underline">{siteConfig.contactEmail}</a>.
        </p>
        <p className="mt-8">
          <Link href="/" className="font-semibold text-accent hover:underline">Back to the front page →</Link>
        </p>
      </div>
    </div>
  );
}
