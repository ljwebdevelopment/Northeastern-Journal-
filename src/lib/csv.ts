/** Quotes a CSV value and defuses spreadsheet formula injection (=, +, -, @). */
export function csvCell(value: unknown): string {
  if (value == null) return "";
  let text = String(value);
  // A plain negative number is safe, and has to stay a number to be added up.
  if (/^[=+\-@\t\r]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
