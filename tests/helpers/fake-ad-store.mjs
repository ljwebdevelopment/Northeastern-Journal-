/**
 * A tiny in-memory stand-in for the parts of Supabase the ad orders and the
 * Finances ledger use, plugged in under the real supabase-js client.
 */
import { createClient } from "@supabase/supabase-js";

const json = (body, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function fakeAdStore() {
  const rows = [];
  const files = new Map();
  /** The ledger and its handled events, each with the one column that must be unique. */
  const ledger = [];
  const events = [];
  const donations = [];
  const finance = {
    "/rest/v1/donations": { rows: donations, unique: "id" },
    "/rest/v1/finance_entries": { rows: ledger, unique: "stripe_balance_transaction_id" },
    "/rest/v1/finance_stripe_events": { rows: events, unique: "event_id" },
  };

  const matches = (row, params) =>
    [...params].every(([key, value]) => {
      const op = /^(eq|neq|lt|gt)\.(.*)$/.exec(value);
      if (!op || ["select", "limit", "order"].includes(key)) return true;
      if (op[1] === "eq") return String(row[key]) === op[2];
      if (op[1] === "neq") return String(row[key]) !== op[2];
      return op[1] === "lt" ? row[key] < op[2] : row[key] > op[2];
    });

  async function handle(input, init = {}) {
    const url = new URL(typeof input === "string" ? input : input.url);
    const method = init.method ?? "GET";
    const headers = new Headers(init.headers);
    const path = decodeURIComponent(url.pathname);

    const table = finance[path];
    if (table && method === "GET") return json(table.rows.filter((r) => matches(r, url.searchParams)));
    if (table && method === "POST") {
      const row = { id: crypto.randomUUID(), ...JSON.parse(init.body) };
      if (table.rows.some((r) => r[table.unique] === row[table.unique])) {
        return json({ code: "23505", message: "duplicate key" }, 409);
      }
      table.rows.push(row);
      return json([row], 201);
    }

    if (path === "/rest/v1/ad_orders") {
      const found = rows.filter((r) => matches(r, url.searchParams));
      let out = found;
      if (method === "POST") {
        const row = {
          checkout_token: crypto.randomUUID(),
          payment_status: "unpaid",
          review_status: "pending_review",
          created_at: new Date().toISOString(),
          ...JSON.parse(init.body),
        };
        rows.push(row);
        out = [row];
      } else if (method === "PATCH") {
        for (const row of found) Object.assign(row, JSON.parse(init.body));
      } else if (method === "DELETE") {
        for (const row of found) rows.splice(rows.indexOf(row), 1);
      }
      return headers.get("accept")?.includes("pgrst.object") ? json(out[0] ?? null, out[0] ? 200 : 406) : json(out);
    }

    const signed = /^\/storage\/v1\/object\/upload\/sign\/ad-images\/(.+)$/.exec(path);
    if (signed && method === "POST") return json({ url: `/object/upload/sign/ad-images/${signed[1]}?token=t` });
    if (path === "/storage/v1/object/ad-images" && method === "DELETE") {
      for (const name of JSON.parse(init.body).prefixes) files.delete(name);
      return json([]);
    }
    const object = /^\/storage\/v1\/object\/(?:authenticated\/)?ad-images\/(.+)$/.exec(path);
    if (object && method === "GET") {
      const bytes = files.get(object[1]);
      return bytes ? new Response(bytes) : json({ message: "not found", statusCode: "404" }, 404);
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  }

  const db = createClient("http://db.test", "key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: handle },
  });
  return { db, rows, files, ledger, events, donations };
}
