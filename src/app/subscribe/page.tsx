import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { PrintPlanButton } from "@/components/subscribe/print-plan-button";

export const metadata: Metadata = {
  title: "Subscribe",
  description: "Print subscription plans for the Northeastern Journal.",
  alternates: { canonical: `${siteConfig.url}/subscribe` },
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export default function SubscribePage() {
  const { enabled, plans } = siteConfig.printSubscriptions;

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

      <header className="mx-auto max-w-2xl text-center">
        <p className="kicker">Print Edition</p>
        <h1 className="mt-2 font-serif text-4xl font-bold sm:text-5xl">Subscribe</h1>
        <p className="mt-3 text-base text-muted">
          Prefer your inbox? The{" "}
          <Link href="/newsletter" className="font-semibold text-accent hover:underline">
            Sunday Letter
          </Link>{" "}
          is free.
        </p>
      </header>

      <section aria-label="Print plans" className="mx-auto mt-10 max-w-3xl">
        <ul className="grid gap-6 sm:grid-cols-2">
          {plans.map((plan) => (
            <li
              key={plan.id}
              className="flex flex-col rounded-2xl border border-border bg-surface p-6"
            >
              <h2 className="font-serif text-2xl font-bold">{plan.name}</h2>
              <p className="mt-2 text-lg font-semibold">
                {plan.priceYearly === null ? (
                  "Price coming soon"
                ) : (
                  <>
                    {usd.format(plan.priceYearly)}
                    <span className="text-sm font-normal text-muted">/year</span>
                  </>
                )}
              </p>
              <p className="mt-2 flex-1 text-sm text-muted">{plan.description}</p>
              <div className="mt-6">
                <PrintPlanButton plan={plan} />
              </div>
            </li>
          ))}
        </ul>
        {!enabled && (
          <p className="mt-4 text-center text-sm text-muted">Print delivery is launching soon.</p>
        )}
      </section>
    </div>
  );
}
