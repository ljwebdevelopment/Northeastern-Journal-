import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { isAdsCheckoutOpen } from "@/lib/ads/config";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Thank you for advertising",
  robots: { index: false, follow: false },
};

/** Where Stripe sends an advertiser after paying. The webhook records the order, not this page. */
export default function AdThanksPage() {
  if (!isAdsCheckoutOpen()) notFound();
  return (
    <div className="content-container py-16">
      <div className="mx-auto max-w-xl text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-accent" aria-hidden="true" />
        <h1 className="mt-4 font-serif text-4xl font-bold">Thank you for your support</h1>
        <p className="mt-4 text-lg">Your ad is now pending review. We review every ad before it runs.</p>
        <p className="mt-3 text-muted">
          Questions? Email{" "}
          <a href={`mailto:${siteConfig.contactEmail}`} className="font-semibold text-accent hover:underline">
            {siteConfig.contactEmail}
          </a>
          .
        </p>
        <p className="mt-8">
          <Link href="/" className="font-semibold text-accent hover:underline">Back to the front page →</Link>
        </p>
      </div>
    </div>
  );
}
