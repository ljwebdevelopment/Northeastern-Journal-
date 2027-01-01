import { NextResponse, type NextRequest } from "next/server";
import { checkAdDetails } from "@/lib/ads/details";
import { fileProblem, type AdFileType } from "@/lib/ads/files";
import { startOrder } from "@/lib/ads/orders";
import { includesPrint, includesSite, toAdChoice } from "@/lib/ads/pricing";
import { clientIp, closedResponse, fail, underLimit } from "@/lib/ads/request";
import { verifyCaptcha } from "@/lib/security/captcha";

/**
 * Step 1 of an ad order: saves the details and returns private, one-time
 * upload links. Any price in the request is ignored; the server looks it up
 * from the placement, size and billing. Refuses while checkout is closed.
 */
export const runtime = "nodejs";

type FileInput = { type?: unknown; size?: unknown } | null | undefined;

const TYPES: readonly AdFileType[] = ["image/jpeg", "image/png", "application/pdf"];

function declared(file: FileInput) {
  const type = TYPES.find((t) => t === file?.type) ?? null;
  return { type, size: typeof file?.size === "number" ? file.size : 0 };
}

export async function POST(request: NextRequest) {
  const closed = closedResponse();
  if (closed) return closed;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object") throw new Error();
  } catch {
    return fail("Invalid request.", 400);
  }

  const choice = toAdChoice(body.placement, body.printSize, body.billing);
  if (!choice) return fail("Please choose where your ad runs, its size, and how you'd like to pay.", 400);

  const checked = checkAdDetails(body, { needsWebsite: includesSite(choice.placement) });
  if (!checked.ok) return fail("Please check the highlighted fields.", 400, checked.errors);

  const errors: Record<string, string> = {};
  const sameImage = choice.placement === "both" && body.sameImage === true;
  const siteFile = declared(body.siteFile as FileInput);
  const printFile = declared(body.printFile as FileInput);
  const wantsSite = includesSite(choice.placement);
  const wantsPrint = includesPrint(choice.placement) && !sameImage;
  if (wantsSite) {
    const problem = fileProblem("site", siteFile);
    if (problem) errors.siteFile = problem;
  }
  if (wantsPrint) {
    const problem = fileProblem("print", printFile);
    if (problem) errors.printFile = problem;
  }
  if (Object.keys(errors).length > 0) return fail("Please check your ad images.", 400, errors);

  const ip = clientIp(request);
  if (!(await underLimit(`ad-order:ip:${ip}`, 8, 3600))) {
    return fail("Too many attempts just now. Please wait a while and try again.", 429);
  }
  const captcha = await verifyCaptcha(typeof body.captchaToken === "string" ? body.captchaToken : null, ip);
  if (!captcha.ok) return fail(captcha.message ?? "Please complete the verification.", 400);

  try {
    const started = await startOrder(choice, checked.details, {
      site: wantsSite ? siteFile.type : null,
      print: sameImage ? "site" : wantsPrint ? printFile.type : null,
    });
    return NextResponse.json({ ok: true, ...started });
  } catch (error) {
    console.error("[ads] order failed:", error instanceof Error ? error.message : error);
    return fail("Something went wrong. Please try again, or email us.", 500);
  }
}
