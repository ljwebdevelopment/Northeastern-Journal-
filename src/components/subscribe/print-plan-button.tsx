"use client";

import { siteConfig } from "@/lib/site-config";

type PrintPlan = (typeof siteConfig.printSubscriptions.plans)[number];

/**
 * A print plan's call to action.
 *
 * While print subscriptions are off (`siteConfig.printSubscriptions.enabled`
 * is false) it is a placeholder: it reads "Coming soon", has no click
 * handler and no form, and sends or stores nothing. `aria-disabled` rather
 * than `disabled` keeps it focusable, so screen readers reach it and
 * announce it as unavailable.
 */
export function PrintPlanButton({ plan }: { plan: PrintPlan }) {
  const base =
    "inline-flex min-h-11 w-full items-center justify-center rounded-full px-6 text-sm font-semibold";

  if (!siteConfig.printSubscriptions.enabled) {
    return (
      <button
        type="button"
        aria-disabled="true"
        className={`${base} cursor-not-allowed border border-dashed border-foreground/60 bg-surface-muted text-foreground`}
      >
        Coming soon
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => startPrintCheckout(plan.id)}
      className={`${base} bg-accent text-accent-foreground transition-opacity hover:opacity-90`}
    >
      {plan.cta}
    </button>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function startPrintCheckout(planId: PrintPlan["id"]) {
  // TODO(stripe): start Stripe Checkout for `planId` here.
}
