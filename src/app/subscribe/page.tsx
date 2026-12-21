import type { Metadata } from "next";
import Image from "next/image";
import { Check, Mail } from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { isStripeConfigured } from "@/lib/stripe";
import { issueLabel } from "@/lib/print/first-issue";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { FreePlanSignup } from "@/components/subscribe/free-plan-signup";
import { PrintPlanButton } from "@/components/subscribe/print-plan-button";
import { PrintNotice } from "@/components/subscribe/print-notice";

export const metadata: Metadata = {
  title: "Subscribe",
  description:
    "Subscribe to the Northeastern Journal: read free online with the Sunday Letter, or get our monthly print edition mailed to you for $100 a year.",
  alternates: { canonical: `${siteConfig.url}/subscribe` },
};

const ONLINE_FEATURES = ["The Sunday Letter", "Full website access"];

function Features({ items, highlight }: { items: readonly string[]; highlight?: string }) {
  return (
    <ul className="mt-5 flex-1 space-y-2.5">
      {/* An included benefit leads the list, tinted so it reads as a bonus. */}
      {highlight && (
        <li className="-mx-2 flex gap-2.5 rounded-lg bg-accent/10 px-2 py-2 text-sm font-semibold leading-snug">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          {highlight}
        </li>
      )}
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-sm leading-snug">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

export default function SubscribePage() {
  const print = siteConfig.printSubscription;
  const launch = issueLabel(print.launchIssue);

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Subscribe", href: "/subscribe" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Subscribe", url: `${siteConfig.url}/subscribe` },
            ])
          ),
        }}
      />

      {/* The hero: on desktop the heading sits left and the print edition right;
          below that the image is stacked above the heading. The heading comes
          first in the markup so it reads first; `order-first` lifts the image
          above it on narrower screens. */}
      <div className="mx-auto grid max-w-5xl items-center gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_480px] lg:gap-12">
        <header className="mx-auto max-w-2xl text-center lg:mx-0 lg:text-left">
          <h1 className="font-serif text-4xl font-bold sm:text-5xl">
            Subscribe to the Northeastern Journal
          </h1>
          <p className="mt-3 text-base text-muted">
            Read us free online, or get the paper in your mailbox every month.
          </p>
        </header>

        {/* A transparent cutout with no frame: toned down to the page's warm
            paper and faded out at the bottom (.nj-print-hero in globals.css). */}
        <Image
          src="/images/print-edition-fan.webp"
          alt="The Northeastern Journal's monthly print edition, with its pages fanned out."
          width={1375}
          height={1022}
          sizes="(min-width: 1024px) 480px, (min-width: 600px) 420px, 70vw"
          preload
          fetchPriority="high"
          className="nj-print-hero animate-fade-in order-first mx-auto block h-auto w-[70vw] max-w-[420px] md:w-full lg:order-none lg:max-w-[480px] lg:-rotate-2"
        />
      </div>

      <section aria-label="Plans" className="mx-auto mt-10 max-w-4xl">
        <PrintNotice />
        <ul className="grid gap-6 md:grid-cols-2 md:items-stretch">
          <li className="flex flex-col rounded-2xl border border-border bg-surface p-6">
            <h2 className="font-serif text-2xl font-bold">Online</h2>
            <p className="mt-2">
              <span className="font-serif text-3xl font-bold">Free</span>
            </p>
            <Features items={ONLINE_FEATURES} />
            <div className="mt-6">
              <FreePlanSignup />
            </div>
          </li>

          <li id="print" className="flex scroll-mt-24 flex-col rounded-2xl border-2 border-accent bg-surface p-6">
            <p className="mb-2 self-start rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-accent-foreground">
              New: monthly print edition
            </p>
            <h2 className="font-serif text-2xl font-bold">{print.name}</h2>
            <p className="mt-2">
              <span className="font-serif text-3xl font-bold">${print.priceYearly}</span>
              <span className="text-sm text-muted">/year, billed annually</span>
            </p>
            <p className="mt-3 text-sm leading-relaxed">{print.summary}</p>
            <Features items={print.features} highlight={print.includedBenefit} />
            <p className="mt-5 text-sm font-medium leading-snug">{print.fundingLine}</p>
            <div className="mt-5">
              <PrintPlanButton />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {isStripeConfigured
                ? `Payment is handled securely by Stripe. The first edition is ${launch}. Subscribe by the ${print.cutoffDay}th of any month and your first issue is the next month's.`
                : `Print delivery is launching soon. The first edition is ${launch}.`}
            </p>
          </li>
        </ul>

        <div className="mt-6 text-center text-sm text-muted">
          <p>Already get the Sunday Letter? You&apos;re on the free Online plan. Nothing changes.</p>
        </div>
      </section>
    </div>
  );
}
