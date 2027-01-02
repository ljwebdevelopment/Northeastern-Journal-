/**
 * Advertising prices and sizes. This is the one place to change a price.
 *
 * Amounts are whole US dollars. If you change one here, create a matching
 * Price in Stripe and update its ID in `stripe-prices.ts`: checkout compares
 * the two and refuses to sell if they differ.
 *
 * Plain data and pure functions, shared by the page and the server. The
 * server only ever takes the *choices* (placement, size, billing) from the
 * browser and looks the amount up here.
 */

export type Placement = "site" | "print" | "both";
export type Billing = "monthly" | "annual";
export type PrintSize = "business_card" | "eighth" | "quarter" | "half" | "full";

interface Price {
  monthly: number;
  annual: number;
}

export const AD_PRICES: {
  site: Price;
  print: Record<PrintSize, Price>;
  /** Site plus this print size. */
  both: Record<PrintSize, Price>;
} = {
  site: { monthly: 50, annual: 500 },
  print: {
    business_card: { monthly: 35, annual: 350 },
    eighth: { monthly: 60, annual: 600 },
    quarter: { monthly: 110, annual: 1100 },
    half: { monthly: 200, annual: 2000 },
    full: { monthly: 350, annual: 3500 },
  },
  both: {
    business_card: { monthly: 70, annual: 700 },
    eighth: { monthly: 95, annual: 950 },
    quarter: { monthly: 145, annual: 1450 },
    half: { monthly: 235, annual: 2350 },
    full: { monthly: 385, annual: 3850 },
  },
};

/** Said on the "Both" card. Must match the gap between the prices above. */
export const BOTH_MONTHLY_DISCOUNT = 15;

/** The web ad, in CSS pixels. */
export const SITE_AD = { width: 300, height: 250 } as const;

/**
 * The printed area of one newspaper page, in inches. Used only to judge
 * whether an uploaded image has the right shape and enough detail, and to
 * draw the mockup in proportion. Confirm with the printer and edit here.
 */
export const PRINT_PAGE = { widthIn: 10, heightIn: 15, columns: 4, rows: 4 } as const;

/** Smallest first. `cols` x `rows` of the page's 4 x 4 grid. */
export const PRINT_SIZES: readonly { id: PrintSize; label: string; cols: number; rows: number }[] = [
  { id: "business_card", label: "Business Card", cols: 1, rows: 1 },
  { id: "eighth", label: "Eighth Page", cols: 2, rows: 1 },
  { id: "quarter", label: "Quarter Page", cols: 2, rows: 2 },
  { id: "half", label: "Half Page", cols: 4, rows: 2 },
  { id: "full", label: "Full Page", cols: 4, rows: 4 },
];

export const PLACEMENT_LABEL: Record<Placement, string> = {
  site: "Site",
  print: "Print",
  both: "Site and print",
};

export const isPlacement = (v: unknown): v is Placement => v === "site" || v === "print" || v === "both";
export const isBilling = (v: unknown): v is Billing => v === "monthly" || v === "annual";
export const isPrintSize = (v: unknown): v is PrintSize => PRINT_SIZES.some((s) => s.id === v);

export const includesSite = (p: Placement) => p !== "print";
export const includesPrint = (p: Placement) => p !== "site";

export const sizeLabel = (size: PrintSize) => PRINT_SIZES.find((s) => s.id === size)!.label;

/** Something that can be bought. Site ads have no print size; the others need one. */
export type AdChoice =
  | { placement: "site"; printSize: null; billing: Billing }
  | { placement: "print" | "both"; printSize: PrintSize; billing: Billing };

/** Checks untrusted input. Null when it isn't something we sell. */
export function toAdChoice(placement: unknown, printSize: unknown, billing: unknown): AdChoice | null {
  if (!isPlacement(placement) || !isBilling(billing)) return null;
  if (placement === "site") return { placement, printSize: null, billing };
  return isPrintSize(printSize) ? { placement, printSize, billing } : null;
}

function priceRow(choice: Pick<AdChoice, "placement" | "printSize">): Price {
  return choice.placement === "site"
    ? AD_PRICES.site
    : AD_PRICES[choice.placement][choice.printSize as PrintSize];
}

/** What one billing period costs, in dollars. */
export const priceOf = (choice: AdChoice): number => priceRow(choice)[choice.billing];

/** What paying yearly saves against twelve monthly payments, in dollars. */
export function annualSavings(choice: Pick<AdChoice, "placement" | "printSize">): number {
  const row = priceRow(choice);
  return row.monthly * 12 - row.annual;
}

/** Every option for sale: 11 products x 2 billing periods. */
export function allAdChoices(): AdChoice[] {
  const billings: Billing[] = ["monthly", "annual"];
  return billings.flatMap((billing): AdChoice[] => [
    { placement: "site", printSize: null, billing },
    ...(["print", "both"] as const).flatMap((placement) =>
      PRINT_SIZES.map(({ id }): AdChoice => ({ placement, printSize: id, billing }))
    ),
  ]);
}

export const formatDollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;
