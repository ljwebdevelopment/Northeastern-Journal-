"use client";

import { Check } from "lucide-react";
import { AD_PRICES, PRINT_PAGE, formatDollars, sizeLabel, type Billing, type PrintSize } from "@/lib/ads/pricing";
import { cn } from "@/lib/utils";

/** One space on the mockup pages. The two Business Card spaces are the same product. */
export type SpaceId = "full" | "half" | "quarter" | "eighth" | "business_card_1" | "business_card_2";

export const spaceSize = (id: SpaceId): PrintSize => (id.startsWith("business_card") ? "business_card" : (id as PrintSize));
export const firstSpace = (size: PrintSize): SpaceId => (size === "business_card" ? "business_card_1" : size);

/** In reading order; together they fill the right page's 4 x 4 grid exactly. */
const RIGHT_PAGE: { id: SpaceId; span: string; note?: string }[] = [
  { id: "half", span: "col-span-4 row-span-2" },
  { id: "quarter", span: "col-span-2 row-span-2" },
  { id: "eighth", span: "col-span-2" },
  { id: "business_card_1", span: "", note: "left space" },
  { id: "business_card_2", span: "", note: "right space" },
];

export interface PrintArtwork {
  /** Null for a PDF, which browsers can't draw inside the space. */
  url: string | null;
  name: string;
}

/** Two facing newspaper pages. Every ad space is a button that picks that size. */
export function NewspaperMockup({
  placement,
  billing,
  selected,
  onSelect,
  artwork,
}: {
  placement: "print" | "both";
  billing: Billing;
  selected: SpaceId;
  onSelect: (id: SpaceId) => void;
  artwork: PrintArtwork | null;
}) {
  const space = (id: SpaceId, span: string, note?: string) => (
    <AdSpace
      key={id}
      size={spaceSize(id)}
      price={AD_PRICES[placement][spaceSize(id)][billing]}
      billing={billing}
      note={note}
      selected={selected === id}
      artwork={selected === id ? artwork : null}
      onSelect={() => onSelect(id)}
      className={span}
    />
  );

  return (
    <div role="group" aria-label="Newspaper pages: pick an ad space" className="grid gap-6 md:grid-cols-2 md:gap-0">
      <Page number={4} side="left">{space("full", "col-span-4 row-span-4")}</Page>
      <Page number={5} side="right">{RIGHT_PAGE.map((s) => space(s.id, s.span, s.note))}</Page>
    </div>
  );
}

function Page({ number, side, children }: { number: number; side: "left" | "right"; children: React.ReactNode }) {
  return (
    <div className={cn("nj-newsprint card-shadow-lg border border-[#d9cfbc] p-3 sm:p-4", side === "left" ? "md:border-r-0" : "md:border-l-[#c9bda6]")}>
      <div
        aria-hidden="true"
        className={cn(
          "mb-2 flex items-baseline justify-between border-b border-t border-[#3a352c]/60 py-1 font-serif text-[11px] text-[#3a352c]",
          side === "right" && "flex-row-reverse"
        )}
      >
        <span className="font-bold">{number}</span>
        <span className="italic">Northeastern Journal</span>
      </div>
      <div
        className="grid grid-cols-4 grid-rows-4 gap-1.5"
        style={{ aspectRatio: `${PRINT_PAGE.widthIn} / ${PRINT_PAGE.heightIn}` }}
      >
        {children}
      </div>
    </div>
  );
}

function AdSpace({
  size,
  price,
  billing,
  note,
  selected,
  artwork,
  onSelect,
  className,
}: {
  size: PrintSize;
  price: number;
  billing: Billing;
  note?: string;
  selected: boolean;
  artwork: PrintArtwork | null;
  onSelect: () => void;
  className?: string;
}) {
  const small = size === "business_card";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden border border-[#8d8370] bg-[#fdfaf2] p-1 text-center text-[#2b2720] transition-[transform,box-shadow] duration-150",
        "hover:z-10 hover:-translate-y-1 hover:shadow-lg focus-visible:z-10 focus-visible:-translate-y-1 focus-visible:shadow-lg motion-reduce:transform-none motion-reduce:transition-none",
        selected && "z-10 border-brand ring-[3px] ring-brand",
        className
      )}
    >
      {selected && (
        <span aria-hidden="true" className={cn("absolute right-1 top-1 z-10 flex items-center justify-center rounded-full bg-brand text-brand-foreground", small ? "h-4 w-4" : "h-6 w-6")}>
          <Check className={small ? "h-3 w-3" : "h-4 w-4"} strokeWidth={3} />
        </span>
      )}
      {artwork && (
        <>
          <span aria-hidden="true" className="shrink-0 text-[9px] leading-tight">Advertisement</span>
          {artwork.url ? (
            // A file still on the reader's own device, so there's nothing to optimize.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={artwork.url} alt="Your ad, previewed in this space" className="min-h-0 w-full flex-1 object-contain" />
          ) : (
            <span className="flex min-h-0 flex-1 items-center px-1 text-[11px] [overflow-wrap:anywhere]">PDF: {artwork.name}</span>
          )}
        </>
      )}
      <span className={cn("font-serif font-bold leading-tight", artwork || small ? "text-[11px]" : "text-base sm:text-lg")}>
        {sizeLabel(size)}
      </span>
      <span className={cn("leading-tight", artwork || small ? "text-[11px]" : "text-sm")}>
        {formatDollars(price)}
        <span aria-hidden="true">/{billing === "monthly" ? "mo" : "yr"}</span>
        <span className="sr-only"> a {billing === "monthly" ? "month" : "year"}{note && `, ${note}`}</span>
      </span>
    </button>
  );
}
