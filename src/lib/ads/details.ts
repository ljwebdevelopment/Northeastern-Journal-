import { checkEmail } from "@/lib/security/email-validation";

/** The advertiser's details, checked the same way in the form and on the server. */

export interface AdDetails {
  businessName: string;
  contactName: string;
  email: string;
  phone: string | null;
  websiteUrl: string | null;
}

export type AdDetailsField = "businessName" | "contactName" | "email" | "phone" | "websiteUrl";

/** "bakery.com" → "https://bakery.com/". Null unless it is an ordinary web address. */
export function normalizeWebsite(raw: string): string | null {
  const text = raw.trim();
  if (!text || text.length > 500) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || !/\.[a-z][a-z0-9-]+$/i.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function checkAdDetails(
  input: Partial<Record<AdDetailsField, unknown>>,
  { needsWebsite }: { needsWebsite: boolean }
): { ok: true; details: AdDetails } | { ok: false; errors: Partial<Record<AdDetailsField, string>> } {
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const errors: Partial<Record<AdDetailsField, string>> = {};

  const businessName = text(input.businessName);
  if (!businessName) errors.businessName = "Enter your business name.";
  else if (businessName.length > 120) errors.businessName = "Please shorten this to 120 characters.";

  const contactName = text(input.contactName);
  if (!contactName) errors.contactName = "Enter a contact name.";
  else if (contactName.length > 120) errors.contactName = "Please shorten this to 120 characters.";

  const email = checkEmail(text(input.email));
  if (!email.ok) errors.email = email.message;

  const phone = text(input.phone);
  if (phone && (phone.length > 40 || phone.replace(/\D/g, "").length < 7)) {
    errors.phone = "Enter a full phone number, or leave this blank.";
  }

  let websiteUrl: string | null = null;
  if (needsWebsite) {
    websiteUrl = normalizeWebsite(text(input.websiteUrl));
    if (!websiteUrl) errors.websiteUrl = "Enter the web address your ad should open, like yourbusiness.com.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, details: { businessName, contactName, email: email.email, phone: phone || null, websiteUrl } };
}
