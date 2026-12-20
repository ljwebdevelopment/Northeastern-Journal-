import { ADSENSE_CLIENT } from "@/lib/ads";

/**
 * The AdSense loader script. Rendered only by pages that show ads (the front
 * page and article pages), so trust pages such as /subscribe, /newsletter,
 * /about, /standards and /privacy don't download ~290 KB of ad code.
 *
 * A plain async tag (not next/script) so it is in the server HTML, which is
 * where AdSense's site verification looks. React hoists it into <head> and
 * loads it once, however many pages render it during client navigation.
 */
export function AdSenseLoader() {
  return (
    <script
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
      crossOrigin="anonymous"
    />
  );
}
