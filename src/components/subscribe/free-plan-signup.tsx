"use client";

import { useEffect, useId, useRef, useState } from "react";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";

const SOURCE = "subscribe_page";

/**
 * The free Online plan's button. "Sign up free" reveals the existing
 * newsletter form (email only) and moves focus into its email field, so a
 * keyboard user lands where they need to type.
 */
export function FreePlanSignup() {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const opened = useRef(false);

  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    // The id NewsletterSignup gives its email field.
    document.getElementById(`newsletter-email-${SOURCE}`)?.focus();
  }, [open]);

  return (
    <div>
      {!open && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={regionId}
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Sign up free
        </button>
      )}
      <div id={regionId} hidden={!open}>
        {open && <NewsletterSignup variant="inline" source={SOURCE} hideWhenSubscribed={false} privacyNote />}
      </div>
    </div>
  );
}
