/**
 * What kind of piece an article is, so readers can tell reporting from
 * opinion and from material an outside organization supplied.
 *
 *   news    — the Journal's reporting (the default)
 *   opinion — columns, editorials, personal essays, reflections, memoir,
 *             faith essays
 *   press   — press releases and submitted material, labelled
 *             "From <organization>"
 *
 * Stored per article (migration 0022) and set in the editor. When a row has
 * no stored value, `deriveContentType` supplies the same default the editor
 * and the backfill script use, so a story is never unlabelled.
 *
 * No imports: the backfill script and the tests load this file directly.
 */

export const CONTENT_TYPES = ["news", "opinion", "press"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const isContentType = (value: unknown): value is ContentType =>
  typeof value === "string" && (CONTENT_TYPES as readonly string[]).includes(value);

/** Sections whose pieces argue or reflect rather than report. */
export const OPINION_CATEGORIES: ReadonlySet<string> = new Set([
  "opinion",
  "editorial",
  "essays",
  "personal-essay",
  "reflections",
  "memoir",
  "faith",
  "criticism",
  "poetry",
  "generations",
  "community-voices",
]);

/** Bylines that belong to an outside organization's press office. */
export const isPressRole = (role?: string | null) => /press\s*release/i.test(role ?? "");

/**
 * Bylines of people who write in their own voice. On this site every piece
 * under these bylines has been a column or essay, whatever section it was
 * filed in; an editor can switch a reported piece to News.
 */
export const isColumnistRole = (role?: string | null) =>
  /co-?founder|contributor|columnist/i.test(role ?? "");

export interface ContentTypeInputs {
  categorySlug?: string | null;
  authorRole?: string | null;
  authorName?: string | null;
}

export interface DerivedContentType {
  type: ContentType;
  /** The organization, for press material. */
  source?: string;
  /** Why this default was chosen; printed by the backfill script. */
  reason: string;
}

export function deriveContentType({
  categorySlug,
  authorRole,
  authorName,
}: ContentTypeInputs): DerivedContentType {
  if (isPressRole(authorRole)) {
    return {
      type: "press",
      source: authorName?.trim() || undefined,
      reason: `byline role "${authorRole}"`,
    };
  }
  if (categorySlug && OPINION_CATEGORIES.has(categorySlug)) {
    return { type: "opinion", reason: `section "${categorySlug}"` };
  }
  if (isColumnistRole(authorRole)) {
    return { type: "opinion", reason: `columnist byline ("${authorRole}")` };
  }
  return { type: "news", reason: "default" };
}

/** The stored type when there is one, otherwise the derived default. */
export function resolveContentType(
  stored: { type?: string | null; source?: string | null },
  inputs: ContentTypeInputs
): { type: ContentType; source?: string } {
  if (isContentType(stored.type)) {
    const source =
      stored.type === "press"
        ? stored.source?.trim() || inputs.authorName?.trim() || undefined
        : undefined;
    return { type: stored.type, source };
  }
  const { type, source } = deriveContentType(inputs);
  return { type, source };
}

/** "News", "Opinion" or "From Northeastern State University". */
export function contentTypeLabel(type: ContentType, source?: string | null): string {
  if (type === "opinion") return "Opinion";
  if (type === "press") return source?.trim() ? `From ${source.trim()}` : "Press Release";
  return "News";
}

/**
 * Material from partner institutions (NSU, RSU and the like) is stored as
 * `press`. Readers see it marked "From our partners" wherever it appears,
 * followed by the organization's name.
 */
export const PARTNER_LABEL = "From our partners";
export const isPartnerContent = (type?: string | null) => type === "press";

/**
 * What a reader sees: "News", "Opinion", or for partner material
 * "From our partners · Northeastern State University".
 */
export function readerLabel(type: ContentType, source?: string | null): string {
  if (!isPartnerContent(type)) return contentTypeLabel(type, source);
  return source?.trim() ? `${PARTNER_LABEL} · ${source.trim()}` : PARTNER_LABEL;
}

/**
 * The section name beside the label says nothing new when it is the label:
 * "Opinion · Opinion". Callers drop it then.
 */
export const sectionRepeatsLabel = (type: ContentType, categorySlug?: string | null) =>
  type === "opinion" && categorySlug === "opinion";
