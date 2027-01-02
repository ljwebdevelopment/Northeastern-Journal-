/** In-memory donations, payments and newsletter tables, under the real supabase-js client. */
import { createClient } from "@supabase/supabase-js";

const KEYS = { donations: "id", donation_payments: "stripe_payment_id", subscribers: "email" };

export function fakeDonationStore() {
  const tables = { donations: [], donation_payments: [], subscribers: [] };
  const matches = (row, params) =>
    [...params].every(([key, value]) => {
      const op = /^(eq|is)\.(.*)$/.exec(value);
      if (!op || ["select", "limit", "on_conflict"].includes(key)) return true;
      return op[1] === "is" ? (row[key] ?? null) === null : String(row[key]) === op[2];
    });

  async function handle(input, init = {}) {
    const url = new URL(typeof input === "string" ? input : input.url);
    const name = url.pathname.replace("/rest/v1/", "");
    const rows = tables[name];
    if (!rows) throw new Error(`Unexpected request: ${init.method} ${url.pathname}`);
    const found = rows.filter((r) => matches(r, url.searchParams));
    let out = found.map((r) => ({ ...r }));
    if (init.method === "POST") {
      const body = JSON.parse(init.body);
      const row = name === "donations"
        ? { status: "pending", subscription_status: null, manage_token: crypto.randomUUID(), ...body }
        : name === "subscribers" ? { id: crypto.randomUUID(), unsubscribe_token: "unsub", ...body } : { receipt_sent_at: null, ...body };
      if (rows.some((r) => r[KEYS[name]] === row[KEYS[name]])) {
        const ignore = new Headers(init.headers).get("prefer")?.includes("ignore-duplicates");
        return Response.json(ignore ? [] : { code: "23505", message: "duplicate" }, { status: ignore ? 201 : 409 });
      }
      rows.push(row);
      out = [row];
    } else if (init.method === "PATCH") {
      found.forEach((r) => Object.assign(r, JSON.parse(init.body)));
      out = found.map((r) => ({ ...r }));
    } else if (init.method === "DELETE") {
      found.forEach((r) => rows.splice(rows.indexOf(r), 1));
    }
    return Response.json(out);
  }

  const db = createClient("http://db.test", "key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: handle },
  });
  return { db, ...tables };
}
