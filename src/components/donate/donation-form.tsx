"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  AMOUNTS,
  AMOUNT_ERROR,
  MESSAGE_MAX,
  checkDonation,
  formatAmount,
  readCustomAmount,
  summaryLine,
  type DonationField,
  type Frequency,
} from "@/lib/donations/donation";
import { cn } from "@/lib/utils";
import { SecurityCheck } from "@/components/shared/checkout-security-check";

type Errors = Partial<Record<DonationField, string>>;
const ERROR_ORDER: DonationField[] = ["amount", "name", "email", "message"];
const NOTICES: Record<string, string> = {
  canceled: "No problem: you left checkout and haven't been charged.",
  "manage-invalid": "That link didn't work. Please use the one in your latest receipt, or email us and we'll help.",
};

const option =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-2 text-center font-semibold has-[:checked]:bg-brand has-[:checked]:text-brand-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";
// 16px on phones, so iOS doesn't zoom in on focus.
const input = "mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm";

/**
 * The form on /donate. `open` comes from the server. While it is false this
 * component makes no network requests, so nothing typed here leaves the page.
 */
export function DonationForm({ open, contactEmail, taxNote }: { open: boolean; contactEmail: string; taxNote: string }) {
  const [frequency, setFrequency] = useState<Frequency>("one_time");
  const [choice, setChoice] = useState<number | "other">(1000);
  const [custom, setCustom] = useState("");
  const [details, setDetails] = useState({ name: "", email: "", message: "" });
  const [newsletter, setNewsletter] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const onToken = useCallback((t: string) => setToken(t), []);

  const cents = choice === "other" ? readCustomAmount(custom) : choice;
  const clear = (key: DonationField) => errors[key] && setErrors((e) => ({ ...e, [key]: undefined }));

  // Back from Stripe. The page is static, so read it here.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("donation") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Object.hasOwn(NOTICES, code)) setNotice(NOTICES[code]);
    // The browser's Back button can bring this page back exactly as it was left, still waiting.
    const wake = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", wake);
    return () => window.removeEventListener("pageshow", wake);
  }, []);

  function showErrors(found: Errors) {
    setErrors(found);
    const first = ERROR_ORDER.find((key) => found[key]);
    if (first) document.getElementById(first === "amount" && choice !== "other" ? "donate-amount-first" : `donate-${first}`)?.focus();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!open || busy) return;
    setNotice(null);
    const donation = { frequency, amountCents: cents, ...details, newsletter };
    const checked = checkDonation(donation);
    if (!checked.ok) return showErrors(checked.errors);
    if (!token) return setNotice("The security check is still running. Please try again in a moment.");

    setBusy(true);
    try {
      const response = await fetch("/api/donate/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...donation, captchaToken: token }),
      });
      const result = await response.json();
      if (result.ok) return window.location.assign(result.url);
      if (result.errors) showErrors(result.errors);
      setNotice(result.message);
    } catch {
      setNotice("Something went wrong and you haven't been charged. Please check your connection and try again.");
    }
    setBusy(false);
    // A security token works once, so the next try needs a new one.
    setToken("");
    setAttempt((n) => n + 1);
  }

  const described = (key: DonationField, hint?: string) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": [hint, errors[key] && `donate-${key}-error`].filter(Boolean).join(" ") || undefined,
  });
  const problem = (key: DonationField) =>
    errors[key] && <p id={`donate-${key}-error`} className="mt-1 text-sm text-brand">{errors[key]}</p>;
  const detail = (key: "name" | "email" | "message") => ({
    id: `donate-${key}`,
    value: details[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDetails((d) => ({ ...d, [key]: e.target.value }));
      clear(key);
    },
  });
  const button = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 font-semibold";

  return (
    // No `name` attributes on the text fields: even without JavaScript they can't be submitted anywhere.
    <form noValidate onSubmit={submit} aria-label="Donate" className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-5 sm:p-8">
      <p role="status" className={cn(notice && "mb-6 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium")}>{notice}</p>

      <fieldset>
        <legend className="font-serif text-xl font-bold">How often?</legend>
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-surface-muted p-1">
          {([["one_time", "One time"], ["monthly", "Monthly"]] as const).map(([value, label]) => (
            <label key={value} className={option}>
              <input type="radio" name="donate-frequency" value={value} checked={frequency === value} onChange={() => setFrequency(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-8">
        <legend className="font-serif text-xl font-bold">How much?</legend>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[...AMOUNTS, "other" as const].map((value, i) => (
            <label key={value} className={cn(option, "border-2 border-border hover:border-accent/60 has-[:checked]:border-brand")}>
              <input
                id={i === 0 ? "donate-amount-first" : undefined}
                type="radio"
                name="donate-amount"
                value={value}
                checked={choice === value}
                onChange={() => {
                  setChoice(value);
                  clear("amount");
                }}
                className="sr-only"
              />
              {value === "other" ? "Other" : formatAmount(value)}
            </label>
          ))}
        </div>
        {choice === "other" && (
          <div className="mt-4">
            <label htmlFor="donate-amount" className="text-sm font-semibold">Your amount</label>
            <div className="relative">
              <span aria-hidden="true" className="absolute left-3 top-1/2 mt-[0.1875rem] -translate-y-1/2 text-muted">$</span>
              <input
                id="donate-amount"
                inputMode="decimal"
                autoComplete="off"
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  clear("amount");
                }}
                {...described("amount", "donate-amount-hint")}
                className={cn(input, "pl-7")}
              />
            </div>
            <p id="donate-amount-hint" className="mt-1 text-xs text-muted">From $1 to $5,000.</p>
          </div>
        )}
        {problem("amount")}
      </fieldset>

      <div className="mt-8 grid gap-5">
        <h2 className="font-serif text-xl font-bold">Your details</h2>
        <div>
          <label htmlFor="donate-name" className="text-sm font-semibold">Name</label>
          <input {...detail("name")} {...described("name")} autoComplete="name" maxLength={120} className={input} />
          {problem("name")}
        </div>
        <div>
          <label htmlFor="donate-email" className="text-sm font-semibold">Email</label>
          <input {...detail("email")} {...described("email", "donate-email-hint")} type="email" autoComplete="email" maxLength={254} className={input} />
          <p id="donate-email-hint" className="mt-1 text-xs text-muted">For your receipt.</p>
          {problem("email")}
        </div>
        <div>
          <label htmlFor="donate-message" className="text-sm font-semibold">Message to the newsroom (optional)</label>
          <textarea {...detail("message")} {...described("message", "donate-message-hint")} rows={3} maxLength={MESSAGE_MAX} className={input} />
          <p id="donate-message-hint" className="mt-1 text-xs text-muted">
            Private. Up to {MESSAGE_MAX} characters{details.message && ` (${MESSAGE_MAX - details.message.length} left)`}.
          </p>
          {problem("message")}
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} className="h-5 w-5 shrink-0 accent-brand" />
          Also send me the Sunday Letter, the Journal&apos;s free weekly email.
        </label>
      </div>

      <div className="mt-8 border-t border-border pt-6">
        <p aria-live="polite" data-testid="donate-summary" className="text-center font-serif text-xl font-bold">
          {cents === null ? AMOUNT_ERROR : summaryLine(frequency, cents)}
        </p>
        {open && (
          <div className="mt-5">
            <SecurityCheck key={attempt} onToken={onToken} />
          </div>
        )}
        <div className="mt-5">
          {open ? (
            <button type="submit" aria-disabled={busy} className={cn(button, "bg-accent text-accent-foreground hover:opacity-90", busy && "opacity-60")}>
              {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {busy ? "Opening secure checkout…" : "Donate"}
            </button>
          ) : (
            // `aria-disabled` keeps it reachable, so screen readers announce it as unavailable.
            <button
              type="button"
              aria-disabled="true"
              aria-describedby="donate-closed-note"
              className={cn(button, "cursor-not-allowed border border-dashed border-foreground/60 bg-surface-muted text-foreground")}
            >
              Coming soon
            </button>
          )}
        </div>
        {!open && (
          <p id="donate-closed-note" className="mt-3 text-center text-sm leading-relaxed">
            Online donations are almost ready. Questions? Email{" "}
            <a href={`mailto:${contactEmail}`} className="font-semibold text-accent underline underline-offset-2 [overflow-wrap:anywhere]">{contactEmail}</a>.
          </p>
        )}
        <p className="mt-3 text-center text-sm text-muted">{taxNote}</p>
        <p className="mt-3 text-center text-xs text-muted">
          {open ? (
            <>Card payments are handled by Stripe. Our <Link href="/privacy#donors" className="underline">privacy notice</Link> explains what we keep.</>
          ) : (
            <>Nothing you type here is sent or saved yet.</>
          )}
        </p>
      </div>
    </form>
  );
}
