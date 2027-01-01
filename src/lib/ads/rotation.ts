/** Shares pages out evenly among ads. The same page keeps the same ad, so it can be cached. */
export function pickForPage<T>(ads: readonly T[], pageKey: string): T | null {
  if (ads.length === 0) return null;
  let hash = 0;
  for (const char of pageKey) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return ads[hash % ads.length];
}
