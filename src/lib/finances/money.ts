/**
 * Money as whole cents. Nothing here goes through a decimal number: dollars
 * typed into a form are read digit by digit, because 1.15 * 100 is not 115.
 */

/** "1,450.50", "$20" or "20.5" as cents; null if it isn't an amount above zero. */
export function parseCents(text: string): number | null {
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1].replace(/,/g, "")) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  // The ledger's own limit: one billion dollars.
  return cents > 0 && cents <= 100_000_000_000 ? cents : null;
}

const digits = (cents: number) => {
  const abs = Math.abs(cents);
  return { whole: Math.trunc(abs / 100), rest: String(abs % 100).padStart(2, "0") };
};

/** 145050 → "$1,450.50"; a loss or money out reads "−$20.00". */
export function formatCents(cents: number): string {
  const { whole, rest } = digits(cents);
  return `${cents < 0 ? "−" : ""}$${whole.toLocaleString("en-US")}.${rest}`;
}

/** 145050 → "1450.50", for spreadsheets and form fields. */
export function plainCents(cents: number): string {
  const { whole, rest } = digits(cents);
  return `${cents < 0 ? "-" : ""}${whole}.${rest}`;
}
