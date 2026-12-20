import type { Metadata } from "next";
import { Check } from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { FreePlanSignup } from "@/components/subscribe/free-plan-signup";
import { PrintPlanButton } from "@/components/subscribe/print-plan-button";

export const metadata: Metadata = {
  title: "Subscribe",
  description:
    "Subscribe to the Northeastern Journal: read free online with the Sunday Letter, or add the monthly print edition mailed to you.",
  alternates: { canonical: `${siteConfig.url}/subscribe` },
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const ONLINE_FEATURES = [
  "Monthly edition by email",
  "The Sunday Letter",
  "Full website access",
];

function Features({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 flex-1 space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-sm leading-snug">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Price({ amount }: { amount: number | null }) {
  if (amount === null) {
    return <p className="mt-2 text-lg font-semibold">Price coming soon</p>;
  }
  return (
    <p className="mt-2">
      <span className="font-serif text-3xl font-bold">{usd.format(amount)}</span>
      <span className="text-sm text-muted">/year</span>
    </p>
  );
}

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
        <h1 className="font-serif text-4xl font-bold sm:text-5xl">
          Subscribe to the Northeastern Journal
        </h1>
        <p className="mt-3 text-base text-muted">
          Choose how you want to read us. You can change plans anytime.
        </p>
      </header>

      <section aria-label="Plans" className="mx-auto mt-10 max-w-5xl">
        <ul className="grid gap-6 md:grid-cols-3 md:items-stretch">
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

          {plans.map((plan) => (
            <li
              key={plan.id}
              className={cn(
                "flex flex-col rounded-2xl bg-surface p-6",
                plan.badge ? "border-2 border-accent" : "border border-border"
              )}
            >
              {plan.badge && (
                <p className="mb-2 self-start rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-accent-foreground">
                  {plan.badge}
                </p>
              )}
              <h2 className="font-serif text-2xl font-bold">{plan.name}</h2>
              <Price amount={plan.priceYearly} />
              <Features items={plan.features} />
              <div className="mt-6">
                <PrintPlanButton plan={plan} />
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6 space-y-1 text-center text-sm text-muted">
          {!enabled && <p>Print delivery is launching soon.</p>}
          <p>Already get the Sunday Letter? You&apos;re on the free Online plan. Nothing changes.</p>
        </div>
      </section>
    </div>
  );
}
