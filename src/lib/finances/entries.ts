import { isSendableEmail } from "@/lib/security/email-validation";
import type { FinanceEntryRow } from "@/lib/supabase/types";
import { AD_SOURCES, HAND_METHODS, HAND_SOURCES, INCOME_METHODS, type Method, type Source } from "./labels";
import { parseCents } from "./money";
import { isDay } from "./range";

/** Reads and checks the hand-entry forms. The database enforces the same rules again. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const no = (error: string) => ({ ok: false as const, error });

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Stripe's own charges reach the ledger from Stripe, so typing them in would count them twice. */
export const isStripeFee = (paidTo: string, description: string) =>
  /^\s*stripe\b/i.test(paidTo) || /stripe.*fee|fee.*stripe/i.test(description);
export const STRIPE_FEE_MESSAGE =
  "Stripe's fees are recorded automatically, so adding them here would count them twice.";

export type HandEntry = Pick<
  FinanceEntryRow,
  "occurred_on" | "amount_cents" | "source" | "category_id" | "counterparty" | "description" | "payment_method" | "receipt_path"
> & { customer_email?: string | null };

export function readEntry(
  form: FormData,
  kind: "income" | "expense",
  today: string,
  /** Which kinds of income this form may record. */
  sources: Source[] = [...HAND_SOURCES, ...AD_SOURCES]
): Checked<HandEntry> {
  const day = text(form, "date");
  if (!isDay(day)) return no("Enter the date the money changed hands.");
  if (day > today) return no("The date can't be in the future.");

  const cents = parseCents(text(form, "amount"));
  if (cents === null) return no("Enter the amount in dollars and cents, like 125 or 125.50.");

  const counterparty = text(form, "counterparty");
  if (!counterparty || counterparty.length > 200) {
    return no(kind === "income" ? "Enter who paid us (up to 200 characters)." : "Enter who was paid (up to 200 characters).");
  }
  const description = text(form, "description");
  if (description.length > 1000) return no("The description is too long (1,000 characters at most).");

  const method = text(form, "method") as Method;
  if (!(kind === "income" ? INCOME_METHODS : HAND_METHODS).includes(method)) return no("Choose how it was paid.");

  const receipt = text(form, "receipt_path");
  if (receipt && !/^[0-9a-f-]{36}\.(jpg|png|pdf)$/.test(receipt)) return no("That receipt didn't upload properly. Please try again.");

  const shared = { occurred_on: day, counterparty, description: description || null, payment_method: method };
  if (kind === "income") {
    const source = text(form, "source") as Source;
    if (!sources.includes(source)) return no("Choose what the income was for.");
    const email = text(form, "email").toLowerCase();
    if (email && !isSendableEmail(email)) return no("That email address doesn't look right. Fix it, or leave it blank.");
    return { ok: true, value: { ...shared, amount_cents: cents, source, category_id: null, receipt_path: null, customer_email: email || null } };
  }
  const category = text(form, "category");
  if (!isId(category)) return no("Choose a category.");
  if (isStripeFee(counterparty, description)) return no(STRIPE_FEE_MESSAGE);
  return { ok: true, value: { ...shared, amount_cents: -cents, source: null, category_id: category, receipt_path: receipt || null } };
}
