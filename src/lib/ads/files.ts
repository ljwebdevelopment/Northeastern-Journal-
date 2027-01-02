import { PRINT_PAGE, PRINT_SIZES, SITE_AD, type PrintSize } from "./pricing";

/**
 * Rules for ad image files, shared by the form and the server. Pure: works on
 * bytes and numbers, so the browser's checks and the server's can't drift.
 */

export const MAX_AD_BYTES = 20 * 1024 * 1024;

export type AdFileType = "image/jpeg" | "image/png" | "application/pdf";
export type AdSlotKind = "site" | "print";

export const ACCEPTED: Record<AdSlotKind, readonly AdFileType[]> = {
  site: ["image/jpeg", "image/png"],
  print: ["image/jpeg", "image/png", "application/pdf"],
};

export const EXTENSION: Record<AdFileType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

/** The type a file really is, from its first bytes. Names and labels can lie. */
export function sniffType(bytes: Uint8Array): AdFileType | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  return null;
}

/** Pixel size from a PNG or JPEG header. Null if the header is missing or broken. */
export function readPixelSize(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = sniffType(bytes);
  const sane = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);

  if (type === "image/png") {
    return bytes.length >= 24 ? sane(view.getUint32(16), view.getUint32(20)) : null;
  }
  if (type !== "image/jpeg") return null;

  // Walk the JPEG segments to the "start of frame", which holds the size.
  let at = 2;
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at += 1; continue; } // padding
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return sane(view.getUint16(at + 7), view.getUint16(at + 5));
    const length = view.getUint16(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}

/** Why a file can't be used, or null when it can. */
export function fileProblem(kind: AdSlotKind, file: { type: AdFileType | null; size: number }): string | null {
  if (!file.type || !ACCEPTED[kind].includes(file.type)) {
    return kind === "site"
      ? "Site ads must be a JPG or PNG image."
      : "Please use a JPG, PNG, or PDF file.";
  }
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_AD_BYTES) return "That file is over 20 MB. Please use a smaller one.";
  return null;
}

/** Below this many dots per inch, print looks soft. */
const MIN_PRINT_DPI = 150;
/** How far the shape may be off before we mention it. */
const SHAPE_TOLERANCE = 0.1;

/** Width / height of a printed space. */
export function printInches(size: PrintSize): { width: number; height: number } {
  const { cols, rows } = PRINT_SIZES.find((s) => s.id === size)!;
  return {
    width: (PRINT_PAGE.widthIn / PRINT_PAGE.columns) * cols,
    height: (PRINT_PAGE.heightIn / PRINT_PAGE.rows) * rows,
  };
}

/** The pixel size an image should be at least, and so also its shape. */
export function wantedPixels(target: { kind: "site" } | { kind: "print"; size: PrintSize }) {
  if (target.kind === "site") return { ...SITE_AD };
  const inches = printInches(target.size);
  return { width: Math.round(inches.width * MIN_PRINT_DPI), height: Math.round(inches.height * MIN_PRINT_DPI) };
}

/** Friendly notes about an image. These never stop anyone. */
export function imageWarnings(
  image: { width: number; height: number },
  target: { kind: "site" } | { kind: "print"; size: PrintSize }
): string[] {
  const want = wantedPixels(target);
  const warnings: string[] = [];
  if (image.width < want.width || image.height < want.height) {
    warnings.push(
      `This image may look blurry. It is ${image.width} x ${image.height} pixels; at least ${want.width} x ${want.height} is best for this space.`
    );
  }
  const ratio = image.width / image.height / (want.width / want.height);
  if (ratio > 1 + SHAPE_TOLERANCE) warnings.push("This image is wider than the space, so it will leave gaps above and below.");
  else if (ratio < 1 - SHAPE_TOLERANCE) warnings.push("This image is taller than the space, so it will leave gaps at the sides.");
  return warnings;
}
