"use client";

import { AlertTriangle } from "lucide-react";
import { ACCEPTED, type AdFileType, type AdSlotKind } from "@/lib/ads/files";

/** An image the advertiser picked. Lives in this browser tab only until they pay. */
export interface PickedImage {
  file: File;
  type: AdFileType;
  /** Preview address; null for a PDF. */
  url: string | null;
  width: number | null;
  height: number | null;
}

export function ImageField({
  kind,
  label,
  hint,
  image,
  error,
  warnings,
  onPick,
  onRemove,
}: {
  kind: AdSlotKind;
  label: string;
  hint: string;
  image: PickedImage | null;
  error?: string;
  warnings: string[];
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const id = `ad-${kind}File`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input
        id={id}
        type="file"
        accept={ACCEPTED[kind].join(",")}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}${warnings.length ? ` ${id}-warnings` : ""}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so picking the same file again after a fix still counts. The
          // browser's own "No file chosen" is hidden; the chosen file shows below.
          e.target.value = "";
          if (file) onPick(file);
        }}
        className="mt-1.5 block w-full cursor-pointer rounded-lg border border-border bg-background p-2 text-sm text-transparent file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-full file:border-0 file:bg-surface-muted file:px-4 file:text-sm file:font-semibold file:text-foreground"
      />
      <p id={`${id}-hint`} className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>
      <div aria-live="polite">
        {error && <p id={`${id}-error`} className="mt-2 text-sm text-brand">{error}</p>}
        {image && (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-2">
            {image.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image.url} alt="" className="h-16 w-20 shrink-0 bg-white object-contain" />
            )}
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{image.file.name}</p>
              <p className="text-xs text-muted">
                {image.width ? `${image.width} x ${image.height} pixels` : "PDFs can't be previewed here. We'll check the size when we review it."}
              </p>
            </div>
            <button type="button" onClick={onRemove} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-accent underline underline-offset-2">
              Remove<span className="sr-only"> {label.toLowerCase()}</span>
            </button>
          </div>
        )}
        {warnings.length > 0 && (
          <ul id={`${id}-warnings`} className="mt-2 space-y-1 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">
            {warnings.map((w) => (
              <li key={w} className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {w}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
