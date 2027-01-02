import { NextResponse, type NextRequest } from "next/server";
import { AdOrderError, finishOrder } from "@/lib/ads/orders";
import { clientIp, closedResponse, fail, underLimit } from "@/lib/ads/request";

/**
 * Step 2 of an ad order, once the images are uploaded: checks the files and
 * returns the address of Stripe's payment page. Refuses while checkout is
 * closed. Nothing is charged here.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const closed = closedResponse();
  if (closed) return closed;

  let body: { orderId?: unknown; token?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const orderId = String(body?.orderId ?? "");
  const token = String(body?.token ?? "");
  if (!UUID.test(orderId) || !UUID.test(token)) return fail("Invalid request.", 400);

  if (!(await underLimit(`ad-checkout:ip:${clientIp(request)}`, 20, 3600))) {
    return fail("Too many attempts just now. Please wait a while and try again.", 429);
  }

  try {
    return NextResponse.json({ ok: true, url: await finishOrder(orderId, token) });
  } catch (error) {
    if (error instanceof AdOrderError) return fail(error.message, 400);
    console.error("[ads] checkout failed:", error instanceof Error ? error.message : error);
    return fail("Something went wrong opening the payment page. Please try again, or email us.", 500);
  }
}
