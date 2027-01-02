import { formatCents, parseCents } from "@/lib/finances/money";
import { checkEmail } from "@/lib/security/email-validation";

/** The rules for a donation, used the same way by the form and the server. */

export type Frequency = "one_time" | "monthly";

/** The amount buttons, in whole cents. */
export const AMOUNTS = [500, 1000, 2500, 5000, 10000];
export const MIN_CENTS = 100;
export const MAX_CENTS = 500_000;
export const MESSAGE_MAX = 500;
export const AMOUNT_ERROR = "Enter an amount from $1 to $5,000.";

export const isAllowedAmount = (cents: unknown): cents is number =>
  Number.isInteger(cents) && (cents as number) >= MIN_CENTS && (cents as number) <= MAX_CENTS;

/** What someone typed under "Other", in cents; null if it isn't allowed. */
export function readCustomAmount(text: string): number | null {
  const cents = parseCents(text);
  return isAllowedAmount(cents) ? cents : null;
}

/** 1000 → "$10"; 1250 → "$12.50" */
export const formatAmount = (cents: number) => formatCents(cents).replace(/\.00$/, "");

export const summaryLine = (frequency: Frequency, cents: number) =>
  frequency === "monthly"
    ? `You're giving ${formatAmount(cents)} a month. Cancel anytime.`
    : `You're giving ${formatAmount(cents)} one time.`;

export interface Donation {
  frequency: Frequency;
  amountCents: number;
  name: string;
  email: string;
  message: string | null;
  newsletter: boolean;
}

export type DonationField = "amount" | "name" | "email" | "message";

export function checkDonation(
  input: Partial<Record<keyof Donation, unknown>>
): { ok: true; donation: Donation } | { ok: false; errors: Partial<Record<DonationField, string>> } {
  const text = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "");
  const errors: Partial<Record<DonationField, string>> = {};

  const { frequency, amountCents } = input;
  // The form only ever sends one of the two; anything else is a tampered request.
  if ((frequency !== "one_time" && frequency !== "monthly") || !isAllowedAmount(amountCents)) errors.amount = AMOUNT_ERROR;

  const name = text(input.name).replace(/\s+/g, " ");
  if (!name) errors.name = "Enter your name.";
  else if (name.length > 120) errors.name = "Please shorten this to 120 characters.";

  const email = checkEmail(text(input.email));
  if (!email.ok) errors.email = email.message;

  const message = text(input.message);
  if (message.length > MESSAGE_MAX) errors.message = `Please shorten this to ${MESSAGE_MAX} characters.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    donation: {
      frequency: frequency as Frequency,
      amountCents: amountCents as number,
      name,
      email: email.email.toLowerCase(),
      message: message || null,
      newsletter: input.newsletter === true,
    },
  };
}
