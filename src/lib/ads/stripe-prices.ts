import "server-only";

import type { AdChoice, Billing, PrintSize } from "./pricing";

/**
 * The Stripe Price ID behind each advertising option.
 *
 * All placeholders for now. Replace each with the real ID from Stripe (it
 * starts with "price_"); see docs/ADS_SETUP.md. These are not secret, but
 * only the server needs them. Checkout stays closed while any is a
 * placeholder.
 */
type PriceIds = Record<Billing, string>;

const STRIPE_PRICE_IDS: {
  site: PriceIds;
  print: Record<PrintSize, PriceIds>;
  both: Record<PrintSize, PriceIds>;
} = {
  site: { monthly: "REPLACE_site_monthly", annual: "REPLACE_site_annual" },
  print: {
    business_card: { monthly: "REPLACE_print_business_card_monthly", annual: "REPLACE_print_business_card_annual" },
    eighth: { monthly: "REPLACE_print_eighth_monthly", annual: "REPLACE_print_eighth_annual" },
    quarter: { monthly: "REPLACE_print_quarter_monthly", annual: "REPLACE_print_quarter_annual" },
    half: { monthly: "REPLACE_print_half_monthly", annual: "REPLACE_print_half_annual" },
    full: { monthly: "REPLACE_print_full_monthly", annual: "REPLACE_print_full_annual" },
  },
  both: {
    business_card: { monthly: "REPLACE_both_business_card_monthly", annual: "REPLACE_both_business_card_annual" },
    eighth: { monthly: "REPLACE_both_eighth_monthly", annual: "REPLACE_both_eighth_annual" },
    quarter: { monthly: "REPLACE_both_quarter_monthly", annual: "REPLACE_both_quarter_annual" },
    half: { monthly: "REPLACE_both_half_monthly", annual: "REPLACE_both_half_annual" },
    full: { monthly: "REPLACE_both_full_monthly", annual: "REPLACE_both_full_annual" },
  },
};

export function stripePriceId(choice: AdChoice): string {
  return choice.placement === "site"
    ? STRIPE_PRICE_IDS.site[choice.billing]
    : STRIPE_PRICE_IDS[choice.placement][choice.printSize][choice.billing];
}

export const isRealPriceId = (id: string) => /^price_\w+$/.test(id);
