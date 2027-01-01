import type { Metadata } from "next";
import { DonationForm } from "@/components/donate/donation-form";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { MoneySection } from "@/components/shared/money-section";
import { isDonationsOpen } from "@/lib/donations/config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Support the Journal",
  description: "The Northeastern Journal is free to read online. Your donation helps pay for local reporting in northeastern Oklahoma.",
  alternates: { canonical: `${siteConfig.url}/donate` },
};

export default function DonatePage() {
  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Support the Journal", href: "/donate" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Support the Journal", url: `${siteConfig.url}/donate` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-3xl text-center">
        <p className="kicker">Donate</p>
        <h1 className="mt-3 text-balance font-serif text-4xl font-bold sm:text-5xl">Support the Journal</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          The Northeastern Journal is free to read online, and we want to keep it that way. Your donation
          helps pay for local reporting in northeastern Oklahoma. Every amount helps, and we&apos;re
          grateful for it.
        </p>
      </header>

      <div className="mt-10">
        <DonationForm open={isDonationsOpen()} contactEmail={siteConfig.contactEmail} taxNote={siteConfig.donationTaxNote} />
      </div>

      <MoneySection closing="Donors support our work, but they have no say over what we report." />
    </div>
  );
}
