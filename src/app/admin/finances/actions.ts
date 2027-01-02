"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/roles";
import { siteDateKey } from "@/lib/dates";
import { HAND_SOURCES, AD_SOURCES, HAND_METHODS, type Method } from "@/lib/finances/labels";
import { isId, isStripeFee, readEntry, STRIPE_FEE_MESSAGE } from "@/lib/finances/entries";
import { parseCents } from "@/lib/finances/money";
import { financeDb } from "@/lib/finances/queries";
import { isDay } from "@/lib/finances/range";
import { canReadStripe, checkAgainstStripe, importFromStripe, type Difference } from "@/lib/finances/stripe-ledger";

/**
 * Administrators only. Every action checks the role itself, because a server
 * action can be called without opening the page; the database checks again.
 */

export type FormResult = { error: string } | undefined;

const PAGE = "/admin/finances";
const NOT_ADMIN = { error: "Administrators only." };
const isAdmin = async () => (await getSessionUser())?.profile.role === "admin";
const today = () => siteDateKey(Date.now());

function saveFailed(what: string, error: { code?: string; message: string }): { error: string } {
  console.error(`[finances] ${what}:`, error.message);
  if (error.code === "23514") return { error: "The database refused that entry. Please check each field." };
  return { error: "That wasn't saved. Please try again." };
}

/** Adds income or an expense by hand, from the Finances page or the Advertising page. */
export async function addEntry(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const kind = form.get("kind") === "expense" ? "expense" : "income";
  const fromAds = kind === "income" && form.get("from") === "ads";
  const id = form.get("id");
  if (!isId(id)) return { error: "Please reload the page and try again." };
  const checked = readEntry(form, kind, today(), fromAds ? AD_SOURCES : HAND_SOURCES);
  if (!checked.ok) return { error: checked.error };

  const db = await financeDb();
  const { error } = await db
    .from("finance_entries")
    .insert({ id, kind, origin: fromAds ? "ads_page" : "manual", ...checked.value });
  // 23505: this same form was already saved (a double click, or a retry). Once is enough.
  if (error && error.code !== "23505") return saveFailed("adding an entry", error);

  revalidatePath(PAGE, "layout");
  redirect(fromAds ? `/admin/advertising?saved=payment&entry=${id}` : `${PAGE}/transactions?range=all&saved=added`);
}

export async function editEntry(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const id = form.get("id");
  if (!isId(id)) return { error: "Please reload the page and try again." };
  const db = await financeDb();
  const { data: entry } = await db.from("finance_entries").select("kind, origin, voided_at").eq("id", id).maybeSingle();
  if (!entry) return { error: "That record no longer exists." };
  if (entry.origin === "stripe") return { error: "Stripe records can't be edited." };
  if (entry.voided_at) return { error: "A voided record can't be edited." };

  const checked = readEntry(form, entry.kind === "expense" ? "expense" : "income", today());
  if (!checked.ok) return { error: checked.error };
  const { data, error } = await db.from("finance_entries").update(checked.value).eq("id", id).select("id");
  if (error) return saveFailed("editing an entry", error);
  if (!data.length) return { error: "That wasn't saved. Please try again." };
  revalidatePath(PAGE, "layout");
  redirect(`${PAGE}/${id}?saved=edited`);
}

export async function voidEntry(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const id = form.get("id");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 500);
  if (!isId(id)) return { error: "Please reload the page and try again." };
  if (!reason) return { error: "Say why it's being voided, so the history makes sense later." };
  const db = await financeDb();
  const { data, error } = await db
    .from("finance_entries")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", id)
    .neq("origin", "stripe")
    .is("voided_at", null)
    .select("id");
  if (error) return saveFailed("voiding an entry", error);
  if (!data.length) return { error: "That record can't be voided." };
  revalidatePath(PAGE, "layout");
  redirect(`${PAGE}/${id}?saved=voided`);
}

// --- Categories and repeating expenses ------------------------------------------

export async function saveCategory(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > 60) return { error: "Enter a name, up to 60 characters." };
  if (/stripe|payment processing|card processing/i.test(name)) return { error: STRIPE_FEE_MESSAGE };
  const id = form.get("id");
  const db = await financeDb();
  const { data, error } = isId(id)
    ? await db.from("finance_categories").update({ name }).eq("id", id).select("id")
    : await db.from("finance_categories").insert({ name }).select("id");
  if (error?.code === "23505") return { error: "There's already a category with that name." };
  if (error) return saveFailed("saving a category", error);
  if (!data.length) return { error: "That wasn't saved. Please try again." };
  revalidatePath(PAGE, "layout");
  redirect(`${PAGE}/settings?saved=category`);
}

export async function addRecurring(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const id = field("id");
  const cents = parseCents(field("amount"));
  const counterparty = field("counterparty");
  const description = field("description");
  const method = field("method") as Method;
  const repeats = field("repeats");
  const category = field("category");
  if (!isId(id)) return { error: "Please reload the page and try again." };
  if (cents === null) return { error: "Enter the amount in dollars and cents, like 125 or 125.50." };
  if (!counterparty || counterparty.length > 200) return { error: "Enter who gets paid (up to 200 characters)." };
  if (!isId(category)) return { error: "Choose a category." };
  if (!HAND_METHODS.includes(method)) return { error: "Choose how it's paid." };
  if (repeats !== "monthly" && repeats !== "yearly") return { error: "Choose monthly or yearly." };
  if (!isDay(field("date"))) return { error: "Enter the first date it's paid." };
  if (description.length > 1000) return { error: "The description is too long (1,000 characters at most)." };
  if (isStripeFee(counterparty, description)) return { error: STRIPE_FEE_MESSAGE };

  const db = await financeDb();
  const { error } = await db.from("finance_recurring").insert({
    id, amount_cents: cents, category_id: category, counterparty, description: description || null,
    payment_method: method, repeats, starts_on: field("date"),
  });
  if (error && error.code !== "23505") return saveFailed("adding a repeating expense", error);
  const { error: postError } = await db.rpc("post_recurring_expenses");
  if (postError) console.error("[finances] adding due expenses:", postError.message);
  revalidatePath(PAGE, "layout");
  redirect(`${PAGE}/settings?saved=recurring`);
}

export async function stopRecurring(form: FormData): Promise<FormResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const id = form.get("id");
  if (!isId(id)) return { error: "Please reload the page and try again." };
  const db = await financeDb();
  // Anything due up to today is added first, so stopping never loses one.
  const { error: postError } = await db.rpc("post_recurring_expenses");
  if (postError) return saveFailed("adding due expenses", postError);
  const { data, error } = await db.from("finance_recurring").update({ ends_on: today() }).eq("id", id).is("ends_on", null).select("id");
  if (error) return saveFailed("stopping a repeating expense", error);
  if (!data.length) return { error: "That one has already stopped." };
  revalidatePath(PAGE, "layout");
  redirect(`${PAGE}/settings?saved=stopped`);
}

// --- Stripe -----------------------------------------------------------------------

export type StripeResult =
  | { error: string }
  | { imported: { added: number; already: number } }
  | { checked: number; differences: Difference[] };

export async function runStripe(task: "import" | "check"): Promise<StripeResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!canReadStripe) return { error: "Stripe isn't connected with a live key yet." };
  try {
    if (task === "import") {
      const imported = await importFromStripe(null);
      revalidatePath(PAGE, "layout");
      return { imported };
    }
    return await checkAgainstStripe();
  } catch (error) {
    console.error(`[finances] ${task}:`, error instanceof Error ? error.message : error);
    return {
      error:
        task === "import"
          ? "The import stopped partway. Nothing was counted twice. Press Import again to finish."
          : "The check couldn't finish. Please try again.",
    };
  }
}
