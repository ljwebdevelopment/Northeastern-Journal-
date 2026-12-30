"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, MailCheck, X } from "lucide-react";
import { CaptchaWidget } from "@/components/shared/captcha-widget";
import { useNewsletterSignup } from "@/components/shared/use-newsletter-signup";
import { readSubscribed } from "@/lib/newsletter/subscribed-flag";

/**
 * "Read the Journal free." A soft invitation to the free Sunday Letter,
 * mounted once for every article page by app/article/layout.tsx.
 *
 * Not a paywall: the story is server-rendered in full and nothing is hidden,
 * blurred or cut. The prompt exists only in the browser, opens over the page
 * (nothing in the page moves), and only:
 *
 *   - for readers this browser doesn't know as subscribers
 *     (lib/newsletter/subscribed-flag: set by any signup on the site)
 *   - if they haven't dismissed it in the last 7 days
 *   - not for signed-in editors (they have a Supabase session cookie;
 *     readers never sign in)
 *   - after they've scrolled ~40% of the story, or after 20 seconds,
 *     whichever comes first, and not while they're typing in a form
 *
 * Signup goes through the same hook and endpoint as every other Sunday Letter
 * form. Built on the native <dialog>: shown with showModal(), the rest of the
 * page is inert, Tab cycles inside it, and Esc, the X and the backdrop close
 * it. Focus goes back where it was on close.
 */

const DISMISSED_KEY = "nj:subscribe-prompt-dismissed";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
const SCROLL_SHARE = 0.4;
const DELAY_MS = 20_000;
/** If the reader is typing when it's due, wait this long and try again. */
const RETRY_MS = 10_000;
const CLOSE_AFTER_SUCCESS_MS = 4_000;
const SOURCE = "article_popup";

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return at > 0 && Date.now() - at < DISMISS_MS;
  } catch {
    return false;
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch {
    // Storage disabled: it may show again on the next article. Acceptable.
  }
}

/** Signed-in newsroom staff carry Supabase's auth cookie; readers never do. */
function isSignedInEditor(): boolean {
  try {
    return /(?:^|;\s*)sb-[^=]*-auth-token(?:\.\d+)?=/.test(document.cookie);
  } catch {
    return false;
  }
}

function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/**
 * Share of the story the reader has reached (0 to 1), measured at the middle
 * of the screen, roughly where the eye is.
 */
function storyProgress(): number {
  const body = document.getElementById("article-body");
  if (body) {
    const rect = body.getBoundingClientRect();
    return rect.height > 0 ? (window.innerHeight / 2 - rect.top) / rect.height : 0;
  }
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  return scrollable > 0 ? window.scrollY / scrollable : 0;
}

/** Fresh state per article, so moving to another story re-arms the timers. */
export function SubscribePrompt() {
  const pathname = usePathname();
  return <PromptForPage key={pathname} />;
}

function PromptForPage() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const { email, setEmail, state, message, onToken, onSubmit, honeypot } =
    useNewsletterSignup(SOURCE);

  // Arm the triggers, unless this reader shouldn't see the prompt at all.
  useEffect(() => {
    if (readSubscribed() || dismissedRecently() || isSignedInEditor()) return;

    let done = false;
    let timer: ReturnType<typeof setTimeout>;

    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
    const fire = () => {
      if (done) return;
      // Never interrupt someone writing a comment or letter.
      if (isTyping()) {
        clearTimeout(timer);
        timer = setTimeout(fire, RETRY_MS);
        return;
      }
      done = true;
      cleanup();
      // They may have signed up with the form under the story meanwhile.
      if (readSubscribed()) return;
      returnFocusRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    // Only real scrolling counts, so a short story doesn't open it on load.
    // A jump button in a two-answer story isn't scrolling either: opening then
    // would cover the answer the reader just asked for. The timer still runs.
    function onScroll() {
      if (/^#answer-\d$/.test(window.location.hash)) return;
      if (window.scrollY > 0 && storyProgress() >= SCROLL_SHARE) fire();
    }

    timer = setTimeout(fire, DELAY_MS);
    window.addEventListener("scroll", onScroll, { passive: true });
    return cleanup;
  }, []);

  // Open as a modal once it's in the DOM, with focus on the dialog itself
  // (not the email field, which would pop the keyboard on a phone).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || dialog.open) return;
    dialog.showModal();
    dialog.focus();
  }, [open]);

  const close = useCallback(
    (reason: "dismissed" | "subscribed") => {
      if (reason === "dismissed") rememberDismissed();
      dialogRef.current?.close();
      setOpen(false);
      const back = returnFocusRef.current;
      if (back && back !== document.body && back.isConnected) back.focus({ preventScroll: true });
    },
    []
  );

  const dismiss = useCallback(
    () => close(state === "done" ? "subscribed" : "dismissed"),
    [close, state]
  );

  // After a successful signup, show the thank-you briefly, then step away.
  useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => close("subscribed"), CLOSE_AFTER_SUCCESS_MS);
    return () => clearTimeout(t);
  }, [state, close]);

  if (!open) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      tabIndex={-1}
      // Keep Tab and Shift+Tab cycling inside the dialog.
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        const items = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), iframe'
          )
        ).filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === dialog)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      // Esc: handled here so it counts as a dismissal.
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      // A click on the dialog element itself (not its content) is the backdrop.
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      className="nj-prompt m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-border bg-background p-0 text-foreground shadow-2xl outline-none backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="relative px-6 pb-7 pt-8 sm:px-8">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <h2 id={titleId} className="pr-8 font-serif text-2xl font-bold leading-tight sm:text-3xl">
          Read the Journal free.
        </h2>

        {state === "done" ? (
          <p
            id={descriptionId}
            role="status"
            className="mt-4 flex items-start gap-2 text-base font-medium leading-relaxed"
          >
            <MailCheck className="mt-1 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            You&apos;re in. Look for The Sunday Letter this Sunday.
          </p>
        ) : (
          <>
            <p id={descriptionId} className="mt-3 text-base leading-relaxed text-muted">
              Subscribing to the Northeastern Journal online is free. You&apos;ll get full
              access to the site and The Sunday Letter, our weekly newsletter that arrives
              every Sunday morning.
            </p>

            <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-2 sm:flex-row" aria-label="Subscribe free">
              {honeypot}
              <label htmlFor="subscribe-prompt-email" className="sr-only">
                Email address
              </label>
              <input
                id="subscribe-prompt-email"
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-invalid={state === "error" || undefined}
                aria-describedby={state === "error" ? "subscribe-prompt-error" : undefined}
                className="min-h-11 w-full flex-1 rounded-full border border-border bg-surface px-4 text-base placeholder:text-muted sm:text-sm"
              />
              <button
                type="submit"
                disabled={state === "sending"}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {state === "sending" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Subscribe free
              </button>
            </form>

            <div className="mt-3 empty:hidden">
              <CaptchaWidget onToken={onToken} />
            </div>

            {state === "error" && (
              <p id="subscribe-prompt-error" role="alert" className="mt-2 text-sm font-medium text-accent">
                {message || "Something went wrong. Please try again."}
              </p>
            )}

            <p className="mt-3 text-xs leading-relaxed text-muted">
              We protect your information. We never sell or share your email address.{" "}
              <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
                Privacy
              </Link>
            </p>

            <p className="mt-5 border-t border-border pt-4 text-sm">
              <Link href="/subscribe" className="font-semibold text-accent hover:underline">
                Want it in print? See print plans <span aria-hidden="true">→</span>
              </Link>
            </p>
          </>
        )}
      </div>
    </dialog>,
    document.body
  );
}
