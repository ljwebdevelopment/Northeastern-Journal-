import { siteConfig } from "@/lib/site-config";
import { isStripeConfigured } from "@/lib/stripe";

/**
 * The print subscription's Subscribe button.
 *
 * A plain form POST to /api/print/checkout, which sends the reader on to
 * Stripe's payment page: it works with JavaScript off, and nothing is
 * collected on our side until Stripe confirms the payment.
 *
 * Until Stripe is set up (no STRIPE_SECRET_KEY or STRIPE_PRINT_PRICE_ID in
 * Vercel) it reads "Coming soon", does nothing and collects nothing.
 * `aria-disabled` rather than `disabled` keeps it focusable, so screen
 * readers reach it and announce it as unavailable.
 */
export function PrintPlanButton() {
  const base =
    "inline-flex min-h-11 w-full items-center justify-center rounded-full px-6 text-sm font-semibold";

  if (!isStripeConfigured) {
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

  const { name, priceYearly } = siteConfig.printSubscription;
  return (
    <form action="/api/print/checkout" method="post">
      <button
        type="submit"
        className={`${base} bg-accent text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
      >
        Subscribe for ${priceYearly}/year
        <span className="sr-only">: {name}, continues to our secure payment page</span>
      </button>
    </form>
  );
}
