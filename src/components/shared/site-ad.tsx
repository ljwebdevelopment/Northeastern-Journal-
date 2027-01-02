import Image from "next/image";
import { getSiteAd } from "@/lib/ads/site-ads";
import { SITE_AD } from "@/lib/ads/pricing";
import { cn } from "@/lib/utils";

/**
 * A local advertiser's 300 x 250 ad, sold on /advertise and approved by an
 * editor. Renders nothing when there is none, or while advertising is off.
 */
export async function SiteAdUnit({ pageKey, className }: { pageKey: string; className?: string }) {
  const ad = await getSiteAd(pageKey);
  if (!ad) return null;
  return (
    <aside data-print-hide aria-label="Advertisement" className={cn("mx-auto w-full max-w-[300px]", className)}>
      <p className="mb-1.5 text-center text-xs text-muted">Advertisement</p>
      <a href={ad.url} target="_blank" rel="sponsored noopener noreferrer" className="block">
        <Image
          src={`/api/ads/${ad.id}/image`}
          alt={ad.businessName}
          width={SITE_AD.width}
          height={SITE_AD.height}
          className="aspect-[6/5] w-full object-contain"
        />
      </a>
    </aside>
  );
}
