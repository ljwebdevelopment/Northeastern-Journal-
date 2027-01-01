import type { Metadata } from "next";
import { LockOpen, PenLine, Printer, Server } from "lucide-react";
import { AdBuilder } from "@/components/advertise/ad-builder";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { isAdsCheckoutOpen } from "@/lib/ads/config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Advertise With Us",
  description:
    "Advertise with the Northeastern Journal, on our website, in our monthly paper, or both. Reach your neighbors and help pay for local reporting.",
  alternates: { canonical: `${siteConfig.url}/advertise` },
};

const MONEY = [
  { icon: PenLine, title: "Paying journalists", text: "Reporters, writers, and photographers who cover our area." },
  { icon: Printer, title: "Printing and mailing", text: "Getting the paper made and delivered each month." },
  { icon: Server, title: "Keeping the site running", text: "Hosting, security, email, and software." },
  { icon: LockOpen, title: "Keeping it free", text: "No paywall for online readers." },
];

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

      <section aria-labelledby="money-heading" className="mt-20 border-t border-border pt-12">
        <h2 id="money-heading" className="text-center font-serif text-2xl font-bold">Where your money goes</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MONEY.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-border bg-surface p-5">
              <Icon className="h-6 w-6 text-accent" aria-hidden="true" />
              <h3 className="mt-3 font-serif text-lg font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mx-auto mt-8 max-w-2xl text-center font-medium">
          Advertisers support our work, but they have no say over what we report.
        </p>
      </section>
    </div>
  );
}
