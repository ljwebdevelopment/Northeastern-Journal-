"use client";

import { useEffect, useState } from "react";

/**
 * A one-line note after a trip to Stripe and back, read from `?print=` in
 * the address. Client-side so /subscribe itself stays a static, cached page.
 */
const MESSAGES: Record<string, string> = {
  canceled: "No problem: you left checkout and haven't been charged.",
  error: "Something went wrong starting checkout. Please try again, or email us.",
  busy: "Too many attempts just now. Please wait a few minutes and try again.",
  unavailable: "Print subscriptions aren't open yet. Please check back soon.",
  "manage-invalid":
    "That subscription link didn't work. Email us and we'll sort it out.",
};

export function PrintNotice() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("print");
    // Read once on arrival; the page is static, so this can't come from the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (key && MESSAGES[key]) setMessage(MESSAGES[key]);
  }, []);

  if (!message) return null;
  return (
    <p role="status" className="mx-auto mb-6 max-w-4xl rounded-xl border border-border bg-surface px-5 py-3 text-sm">
      {message}
    </p>
  );
}
