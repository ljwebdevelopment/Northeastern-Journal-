"use client";

import { useCallback, useState } from "react";
import { BellRing, CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CaptchaWidget } from "./captcha-widget";

/**
 * Per-journalist "Follow" control: new work by this author, by email.
 * Single opt-in, same as the newsletter: submit an address and you're
 * following, with no confirmation click. Labelled "Follow" rather than
 * "Subscribe" so it isn't confused with the paper's subscription plans.
 */
export function AuthorSubscribe({
  authorSlug,
  authorName,
  subscriberCount,
  showCount = true,
  inverted = false,
  compact = false,
}: {
  authorSlug: string;
  authorName: string;
  subscriberCount: number;
  showCount?: boolean;
  inverted?: boolean;
  /** Smaller pill, for sitting inline next to a byline rather than in a hero. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const onToken = useCallback((token: string) => setCaptchaToken(token), []);

  const countLabel =
    subscriberCount === 1 ? "1 follower" : `${subscriberCount.toLocaleString()} followers`;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    setMessage("");

    try {
      const response = await fetch(
        `/api/authors/${encodeURIComponent(authorSlug)}/subscribe`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, company, captchaToken }),
        }
      );
      const data = (await response.json()) as { ok: boolean; message: string };
      setMessage(data.message);
      setState(data.ok ? "done" : "error");
    } catch {
      setState("error");
      setMessage("Network error. Please try again.");
    }
  }

  if (state === "done") {
    return (
      <div
        role="status"
        className={
          inverted
            ? "flex items-start gap-2.5 rounded-xl border border-white/30 bg-white/10 px-5 py-4 text-white"
            : "flex items-start gap-2.5 rounded-xl border border-border bg-surface px-5 py-4"
        }
      >
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p className="text-sm">{message}</p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex items-center font-semibold transition-opacity hover:opacity-90",
            compact ? "gap-1.5 rounded-full px-3.5 py-1.5 text-xs" : "gap-2 rounded-full px-6 py-2.5 text-sm",
            inverted ? "bg-white text-brand" : "bg-brand text-brand-foreground"
          )}
        >
          <BellRing className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden />
          Follow
          <span className="sr-only"> {authorName}</span>
        </button>
        {showCount && (
          <span className={inverted ? "text-sm text-white/80" : "text-sm text-muted"}>
            {countLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-md">
      <p className={inverted ? "text-sm text-white/80" : "text-sm text-muted"}>
        Get {authorName}&rsquo;s new work by email.
      </p>

      {/* Honeypot: off-screen (not display:none, so bots still fill it),
          hidden from assistive tech, unlabelled and out of the tab order. */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <input
          type="text"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        />
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <label htmlFor={`follow-email-${authorSlug}`} className="sr-only">
          Email address
        </label>
        <input
          id={`follow-email-${authorSlug}`}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className={
            inverted
              ? "w-full flex-1 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/60 focus:bg-white/20"
              : "w-full flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-brand"
          }
        />
        <button
          type="submit"
          disabled={state === "sending"}
          className={
            inverted
              ? "inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-brand disabled:opacity-70"
              : "inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground disabled:opacity-70"
          }
        >
          {state === "sending" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Follow
        </button>
      </div>

      <div className="mt-3">
        <CaptchaWidget onToken={onToken} action="author_follow" />
      </div>

      {state === "error" && (
        <p
          role="alert"
          className={
            inverted
              ? "mt-3 rounded-lg bg-white/15 px-4 py-2 text-sm text-white"
              : "mt-3 rounded-lg bg-brand/10 px-4 py-2 text-sm text-brand"
          }
        >
          {message}
        </p>
      )}

      <p className={inverted ? "mt-2 text-xs text-white/70" : "mt-2 text-xs text-muted"}>
        No confirmation email needed. Unsubscribe anytime.
      </p>
    </form>
  );
}
