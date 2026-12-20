"use client";

import Link from "next/link";
import { useCallback, useState, useSyncExternalStore } from "react";
import { Loader2, Mail, MailCheck } from "lucide-react";
import { CaptchaWidget } from "./captcha-widget";

/**
 * Newsletter signup — single opt-in. Posts to /api/newsletter/subscribe,
 * which subscribes the reader immediately and sends a welcome email. There
 * is no confirmation link to click.
 *
 * `inline` is the one-line version that sits right after an article. It
 * hides itself in a browser that has already subscribed: a successful
 * signup from any form on the site is remembered in localStorage. That is
 * the only signal the site has (readers don't sign in, and newsletter links
 * aren't tagged), so a subscriber on a new device will still see it.
 */

const SUBSCRIBED_KEY = "nj:subscribed";

function rememberSubscribed() {
  try {
    localStorage.setItem(SUBSCRIBED_KEY, "1");
  } catch {
    // Private mode or storage disabled: nothing to remember with.
  }
}

function readSubscribed() {
  try {
    return localStorage.getItem(SUBSCRIBED_KEY) === "1";
  } catch {
    return false;
  }
}

const noSubscribe = () => () => {};

export function NewsletterSignup({
  compact = false,
  variant = "panel",
  source = "website",
  hideWhenSubscribed = true,
  showIntro = true,
  privacyNote = false,
}: {
  compact?: boolean;
  variant?: "panel" | "inline";
  source?: string;
  /**
   * Inline only. Set false where the reader asked for the form (the free
   * plan on /subscribe), so it never opens to nothing.
   */
  hideWhenSubscribed?: boolean;
  /**
   * Panel only. Set false on a page that already introduces the Sunday
   * Letter (/newsletter), so neither the "The Sunday Letter" H2 nor the
   * description under it repeats the page's own heading and subtitle.
   */
  showIntro?: boolean;
  /**
   * Inline only. Adds the "unsubscribe any time, never sold" reassurance the
   * panel carries, for places where the form is the main ask (/subscribe).
   */
  privacyNote?: boolean;
}) {
  // The server can't know, so it renders the inline form hidden and the
  // browser shows it after checking. It sits below the story, out of view
  // when the page loads, so it never shifts what the reader is looking at.
  const alreadySubscribed = useSyncExternalStore(noSubscribe, readSubscribed, () => true);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  // Hidden from readers, irresistible to bots.
  const [company, setCompany] = useState("");

  const onToken = useCallback((token: string) => setCaptchaToken(token), []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    setMessage("");

    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source, company, captchaToken }),
      });
      const data = (await response.json()) as { ok: boolean; message: string };

      setMessage(data.message);
      setState(data.ok ? "done" : "error");
      if (data.ok) {
        setEmail("");
        rememberSubscribed();
      }
    } catch {
      setState("error");
      setMessage("Network error. Please try again.");
    }
  }

  // Bot trap. Moved off-screen rather than display:none, because bots skip
  // fields that are display:none and still fill in ones that are only moved
  // out of view. It has no label or other text, so nothing reading the page
  // as text, or a screen reader, ever announces it. Bots go by the `name`.
  const honeypot = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-[9999px] top-auto h-px w-px overflow-hidden"
    >
      <input
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        value={company}
        onChange={(e) => setCompany(e.target.value)}
      />
    </div>
  );

  if (variant === "inline") {
    // Stay visible to show the thank-you after signing up here.
    if (hideWhenSubscribed && alreadySubscribed && state !== "done") return null;
    return (
      // Lays out by its own width (container query), not the window's, so it
      // stacks inside a narrow column such as a plan card on /subscribe.
      <div className="@container rounded-xl border border-border bg-surface px-5 py-5 sm:px-6">
        {state === "done" ? (
          <p role="status" className="flex items-center gap-2 text-sm font-medium">
            <MailCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            {message}
          </p>
        ) : (
          <>
            <p className="font-serif text-lg font-semibold leading-snug">
              Get the week&apos;s northeastern Oklahoma news every Sunday morning.
            </p>
            <form
              onSubmit={onSubmit}
              className="mt-3 flex flex-col gap-2 @md:flex-row"
              aria-label="Newsletter signup"
            >
              {honeypot}
              <label htmlFor={`newsletter-email-${source}`} className="sr-only">
                Email address
              </label>
              <input
                id={`newsletter-email-${source}`}
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-11 w-full flex-1 rounded-full border border-border bg-background px-4 text-sm placeholder:text-muted"
              />
              <button
                type="submit"
                disabled={state === "sending"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {state === "sending" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Subscribe
              </button>
            </form>
            {/* Spaced only when a visible widget (Turnstile) renders. */}
            <div className="mt-3 empty:hidden">
              <CaptchaWidget onToken={onToken} />
            </div>
            {state === "error" && (
              <p role="alert" className="mt-2 text-sm font-medium text-accent">
                {message}
              </p>
            )}
            {privacyNote && (
              <p className="mt-3 text-xs text-muted">
                Unsubscribe in one click, any time. We never sell or share your
                address. See our{" "}
                <a href="/privacy" className="underline hover:text-foreground">
                  privacy notice
                </a>
                .
              </p>
            )}
          </>
        )}
      </div>
    );
  }

  /*
   * Contrast on the red panel (WCAG AA), light / dark theme:
   *   Subscribe button vs the panel ......... 8.6 / 5.0 (3:1 needed)
   *     (the page color: cream in light, near-black in dark)
   *   button text on the button ............. 15.7 / 15.9
   *   hovered: outline, panel text color .... 9.1 / 5.0
   *   placeholder, brand-foreground/85 ...... 5.8 / 4.7
   *   field border, brand-foreground/70 ..... 5.2 / 3.4 (3:1 needed)
   *   small print, full brand-foreground .... 9.1 / 5.0
   * Lighter placeholder or small print falls under 4.5:1 in the dark theme.
   */
  return (
    <div className="rounded-2xl border border-border bg-brand px-6 py-10 text-brand-foreground sm:px-10">
      <div className="mx-auto max-w-xl text-center">
        {state === "done" ? (
          <MailCheck className="mx-auto h-8 w-8 opacity-90" aria-hidden="true" />
        ) : (
          <Mail className="mx-auto h-8 w-8 opacity-90" aria-hidden="true" />
        )}

        {showIntro && (
          <h2 className="mt-4 font-serif text-2xl font-bold sm:text-3xl">
            The Sunday Letter
          </h2>
        )}

        {state === "done" ? (
          <p className="mx-auto mt-3 max-w-md text-sm opacity-95 sm:text-base">{message}</p>
        ) : (
          <>
            {showIntro && (
              <p className="mt-2 text-sm opacity-90 sm:text-base">
                One weekly email from the Northeastern Journal newsroom &mdash;
                local reporting, civic accountability, and the stories behind the
                headlines, delivered Sunday mornings.
              </p>
            )}

            <form
              onSubmit={onSubmit}
              className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row"
              aria-label="Newsletter signup"
            >
              {honeypot}

              <label htmlFor={`newsletter-email-${source}`} className="sr-only">
                Email address
              </label>
              <input
                id={`newsletter-email-${source}`}
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-11 w-full flex-1 rounded-full border border-brand-foreground/70 bg-white/10 px-4 py-2.5 text-sm text-brand-foreground outline-none placeholder:text-brand-foreground/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-foreground"
              />
              <button
                type="submit"
                disabled={state === "sending"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-background bg-background px-6 py-2 text-sm font-bold text-foreground transition-colors hover:bg-transparent hover:text-brand-foreground hover:border-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-foreground disabled:opacity-60"
              >
                {state === "sending" && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                Subscribe
              </button>
            </form>

            <div className="mt-4 flex justify-center">
              <CaptchaWidget onToken={onToken} />
            </div>

            {state === "error" && (
              <p role="alert" className="mt-3 text-sm font-medium">
                {message}
              </p>
            )}

            {!compact && (
              <p className="mt-3 text-xs">
                No confirmation email needed &mdash; you&apos;re subscribed the
                moment you submit. Unsubscribe in one click, any time. We never
                sell or share your address &mdash; see our{" "}
                <a href="/privacy" className="underline">
                  privacy notice
                </a>
                .
              </p>
            )}

            {!compact && (
              <p className="mt-3 text-xs">
                <Link
                  href="/subscribe"
                  className="font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-foreground"
                >
                  Prefer it in print? See print plans{" "}
                  <span aria-hidden="true">→</span>
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
