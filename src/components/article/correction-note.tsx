import { formatDate, toIsoOffset } from "@/lib/dates";
import { cn } from "@/lib/utils";

/**
 * A correction, shown with its date at the end of the story, as the
 * corrections policy on /standards promises. Renders nothing without a note.
 */
export function CorrectionNote({
  note,
  date,
  className,
}: {
  note?: string | null;
  date?: string | null;
  className?: string;
}) {
  const text = note?.trim();
  if (!text) return null;
  return (
    <aside
      aria-label="Correction"
      className={cn("mx-auto max-w-[38rem] border-l-4 border-brand bg-surface px-4 py-3", className)}
    >
      <p className="text-sm leading-relaxed">
        <strong className="font-semibold">
          Correction
          {date && (
            <>
              , <time dateTime={toIsoOffset(date)}>{formatDate(date)}</time>
            </>
          )}
          :
        </strong>{" "}
        {text}
      </p>
    </aside>
  );
}
