import { normalizeWebsite } from "@/lib/ads/details";

/** The optional "sponsored by" line for a section. */
export interface SectionSponsor {
  name: string;
  url: string;
}

/**
 * A section's sponsor, or null. Off by default: shows only when an editor has
 * switched it on and given both a name and a working link (migration 0035).
 */
export function sectionSponsor(row: {
  sponsor_enabled?: boolean | null;
  sponsor_name?: string | null;
  sponsor_url?: string | null;
}): SectionSponsor | null {
  const name = row.sponsor_name?.trim();
  const url = normalizeWebsite(row.sponsor_url ?? "");
  return row.sponsor_enabled === true && name && url ? { name, url } : null;
}
