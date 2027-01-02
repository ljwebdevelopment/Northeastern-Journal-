import { SITE_AD } from "@/lib/ads/pricing";

const Lines = ({ widths }: { widths: string[] }) => (
  <div aria-hidden="true" className="space-y-2">
    {widths.map((w, i) => (
      <div key={i} className={`h-2 rounded-full bg-border ${w}`} />
    ))}
  </div>
);

/** A story page in a browser window, with the 300 x 250 ad where it runs: below the story. */
export function BrowserMockup({ imageUrl }: { imageUrl: string | null }) {
  return (
    <div className="card-shadow-lg overflow-hidden rounded-xl border border-border bg-surface">
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-border bg-surface-muted px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-foreground/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-foreground/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-foreground/20" />
        <span className="ml-2 min-w-0 flex-1 truncate rounded-full bg-surface px-3 py-0.5 text-xs text-muted">
          northeasternjournal.com
        </span>
      </div>
      <div className="mx-auto max-w-xl px-4 py-6 sm:px-8">
        <div aria-hidden="true">
          <p className="border-b border-border pb-3 text-center font-serif text-lg font-bold">
            Northeastern <span className="text-accent">Journal</span>
          </p>
          <div className="mt-5 h-4 w-11/12 rounded bg-foreground/25" />
          <div className="mt-2 h-4 w-3/5 rounded bg-foreground/25" />
          <div className="mt-5 aspect-[16/7] w-full rounded bg-surface-muted" />
        </div>
        <div className="mt-5">
          <Lines widths={["w-full", "w-11/12", "w-full", "w-10/12", "w-2/3"]} />
        </div>
        <div className="mx-auto mt-6 max-w-[300px]">
          <p className="mb-1.5 text-center text-xs text-muted">Advertisement</p>
          <div className="aspect-[6/5] w-full outline-3 outline-brand">
            {imageUrl ? (
              // A file still on the reader's own device, so there's nothing to optimize.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="Your ad, previewed on a story page" className="h-full w-full bg-white object-contain" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center bg-surface-muted text-center">
                <span className="font-serif text-lg font-bold">Your ad here</span>
                <span className="text-sm text-muted">{SITE_AD.width} x {SITE_AD.height}</span>
              </div>
            )}
          </div>
        </div>
        <div className="mt-6">
          <Lines widths={["w-full", "w-4/5"]} />
        </div>
      </div>
    </div>
  );
}
