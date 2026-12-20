import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import { firstIssueForToday } from "@/lib/print/today";
import { issueLabel } from "@/lib/print/first-issue";

export const metadata: Metadata = {
  title: "Thanks for subscribing",
  robots: { index: false, follow: false },
};

// The "first issue" line depends on today's date.
export const dynamic = "force-dynamic";

/**
 * Where Stripe sends the reader after paying. The subscriber record and the
 * confirmation email are created by the webhook, not by this page, so a
 * reader who closes the tab early is still signed up.
 */
export default function PrintThanksPage() {
  const print = siteConfig.printSubscription;
  const first = issueLabel(firstIssueForToday());

  return (
    <div className="content-container py-16">
      <div className="mx-auto max-w-xl text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-accent" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-4xl font-bold">Thank you for subscribing</h1>
        <p className="mt-4 text-lg">
          Your first issue is the <strong>{first}</strong> edition. It should arrive in{" "}
          {print.arrivalWindow} {first}.
        </p>
        <p className="mt-3 text-muted">
          We&apos;ve emailed you a confirmation with your mailing address and a link to change
          it, update your card, or cancel. Stripe sends your receipt separately.
        </p>
        <p className="mt-6 font-medium">{print.fundingLine}</p>
        <p className="mt-8">
          <Link href="/" className="font-semibold text-accent hover:underline">
            Back to the front page →
          </Link>
        </p>
      </div>
    </div>
  );
}
