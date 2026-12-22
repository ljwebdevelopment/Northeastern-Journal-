/**
 * Guest writers: outside writers whose work we republish.
 *
 * Their name, link and credit line are stored on the article itself
 * (migration 0032), never in `authors`, so a guest has no profile page, bio
 * box or staff listing. An article with a guest has no staff author.
 *
 * No imports: the tests load this file directly.
 */

export interface GuestWriter {
  name: string;
  /** Always http(s). */
  url?: string;
  /** e.g. "This column originally appeared in The Globe and Mail." */
  credit?: string;
}

/** The address if it is a valid http or https link, otherwise null. */
export function parseGuestUrl(raw: string | null | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (!/^https?:\/\//i.test(value) || /\s/.test(value)) return null;
  try {
    return new URL(value).href;
  } catch {
    return null;
  }
}

/** The guest on an article row, or undefined for a normal article. */
export function guestFromRow(
  row:
    | { guest_name?: string | null; guest_url?: string | null; guest_credit?: string | null }
    | null
    | undefined
): GuestWriter | undefined {
  const name = row?.guest_name?.trim();
  if (!name) return undefined;
  return {
    name,
    url: parseGuestUrl(row?.guest_url) ?? undefined,
    credit: row?.guest_credit?.trim() || undefined,
  };
}
