"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_CHECKOUT_TURNSTILE_SITE_KEY;

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string | undefined;
  remove: (id: string) => void;
};
const turnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

/**
 * Cloudflare Turnstile for donations and ads, on its own keys so that setting it up
 * changes nothing on the newsletter, comment and letter forms. Drawn by hand rather than on script load, so it also
 * appears after moving here from another page. Each token works once: give
 * this a new `key` to get a fresh one.
 */
export function SecurityCheck({ onToken }: { onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const api = turnstile();
    if (!ready || !api || !box.current || !SITE_KEY) return;
    const id = api.render(box.current, {
      sitekey: SITE_KEY,
      size: "flexible",
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
    return () => {
      if (id) api.remove(id);
    };
  }, [ready, onToken]);

  if (!SITE_KEY) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" onReady={() => setReady(true)} />
      <div ref={box} />
    </>
  );
}
