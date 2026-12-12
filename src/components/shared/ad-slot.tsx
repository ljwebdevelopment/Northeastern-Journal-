"use client";

import { useEffect, useRef, useState } from "react";
import { ADSENSE_CLIENT } from "@/lib/ads";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

type AdSlotProps = {
  /** AdSense ad unit ID (`data-ad-slot`). Unset → nothing renders. */
  slot?: string;
  /**
   * `rail` is a fixed 160×600 skyscraper for the desktop side columns;
   * `responsive` fills its container width and lets AdSense pick the size.
   */
  variant?: "rail" | "responsive";
  className?: string;
};

/**
 * How long to wait for AdSense to report a fill before giving up on the slot.
 * Past this, a late ad would push the page around under a reader who has
 * already started reading, so the slot stays collapsed even if one arrives.
 */
export const AD_FILL_TIMEOUT_MS = 5000;

/**
 * - `pending`: the unit has been requested. It takes up no room and shows
 *   no label, so a slot that never fills leaves no trace on the page.
 * - `filled`: AdSense reported an ad. The label appears and the slot gets
 *   its margins back.
 * - `collapsed`: no fill, ads blocked, or the timeout passed. Nothing is shown.
 */
type FillState = "pending" | "filled" | "collapsed";

/**
 * One labelled AdSense unit that appears only once an ad has rendered.
 *
 * AdSense stamps `data-ad-status="filled"` or `"unfilled"` on the `<ins>`
 * once it has decided, so that attribute is the signal. Before it arrives
 * the `<ins>` is still in the layout at full width (AdSense measures it to
 * choose a size) but has no height, no label and no margins. An ad blocker
 * stops the script from loading, so the attribute never arrives and the
 * timeout collapses the slot.
 *
 * The page still shifts once, when an ad fills, but only for a confirmed ad,
 * never for an empty box.
 */
export function AdSlot({ slot, variant = "responsive", className }: AdSlotProps) {
  const insRef = useRef<HTMLModElement>(null);
  const pushed = useRef(false);
  const [state, setState] = useState<FillState>("pending");

  useEffect(() => {
    const ins = insRef.current;
    if (!slot || !ins) return;

    let settled = false;
    const settle = (next: FillState) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      window.clearTimeout(timer);
      setState(next);
    };

    const read = () => {
      const status = ins.getAttribute("data-ad-status");
      if (status === "filled") settle("filled");
      else if (status === "unfilled") settle("collapsed");
    };

    const observer = new MutationObserver(read);
    observer.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    const timer = window.setTimeout(() => settle("collapsed"), AD_FILL_TIMEOUT_MS);

    // Request the ad once per mount. React's dev double-invoke runs this
    // effect twice, and a second push for the same <ins> is an AdSense error.
    if (!pushed.current) {
      pushed.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // Ad blockers and AdSense's own "already filled" errors land here.
        settle("collapsed");
      }
    }
    read();

    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [slot]);

  if (!slot) {
    if (process.env.NODE_ENV !== "development") return null;
    // Local preview of where a placement sits before its unit exists.
    return (
      <div
        data-print-hide
        className={cn(
          "flex items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted",
          variant === "rail" ? "h-[600px] w-[160px]" : "min-h-[250px] w-full",
          className
        )}
      >
        Ad slot
      </div>
    );
  }

  if (state === "collapsed") return null;

  const filled = state === "filled";

  return (
    <aside
      data-print-hide
      data-ad-state={state}
      aria-label={filled ? "Advertisement" : undefined}
      aria-hidden={filled ? undefined : true}
      className={cn("text-center", className, !filled && "pointer-events-none")}
      // Callers position the slot with margins (`mt-12`); until there is an
      // ad, those would leave a gap of their own, so they are held at zero.
      // The rail is also kept from adding height to its column: its <ins>
      // has to keep its fixed 160×600 size to be filled at all, so it
      // overflows a zero-height box and stays transparent until it fills.
      style={
        filled
          ? undefined
          : {
              marginTop: 0,
              marginBottom: 0,
              ...(variant === "rail" ? { height: 0, opacity: 0 } : null),
            }
      }
    >
      {filled && (
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
          Advertisement
        </p>
      )}
      {variant === "rail" ? (
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: "inline-block", width: 160, height: 600 }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={slot}
        />
      ) : (
        // No min-height: it stays 0px tall until AdSense sizes it for an ad.
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          style={{ display: "block" }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      )}
    </aside>
  );
}
