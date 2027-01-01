import type { Metadata } from "next";
import { AdBuilder } from "@/components/advertise/ad-builder";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { MoneySection } from "@/components/shared/money-section";
import { isAdsCheckoutOpen } from "@/lib/ads/config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Advertise With Us",
  description:
    "Advertise with the Northeastern Journal, on our website, in our monthly paper, or both. Reach your neighbors and help pay for local reporting.",
  alternates: { canonical: `${siteConfig.url}/advertise` },
};

export default function AdvertisePage() {
  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Advertise With Us", href: "/advertise" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Advertise With Us", url: `${siteConfig.url}/advertise` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-3xl text-center">
        <p className="kicker">Advertise</p>
        <h1 className="mt-3 text-balance font-serif text-4xl font-bold sm:text-5xl">Advertise with the Journal</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          The Northeastern Journal is free to read online, and we rely on local advertisers to keep it
          that way. When you advertise with us, you reach your neighbors and help pay for local
          reporting. We appreciate your support.
        </p>
      </header>

      <div className="mt-14">
        <AdBuilder checkoutOpen={isAdsCheckoutOpen()} contactEmail={siteConfig.contactEmail} />
      </div>

      <MoneySection closing="Advertisers support our work, but they have no say over what we report." />
    </div>
  );
}
