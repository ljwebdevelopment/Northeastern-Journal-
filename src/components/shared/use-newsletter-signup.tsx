"use client";

import { useCallback, useState } from "react";
import { rememberSubscribed } from "@/lib/newsletter/subscribed-flag";
import { checkEmail } from "@/lib/security/email-validation";

/**
 * The free Sunday Letter signup, shared by every form that offers it (the
 * newsletter panel, the inline form, /subscribe, the article popup), so they
 * all post to /api/newsletter/subscribe the same way: honeypot, captcha
 * token, and the "subscribed in this browser" flag on success.
 */
export function useNewsletterSignup(source: string) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  // Hidden from readers, irresistible to bots.
  const [company, setCompany] = useState("");

  const onToken = useCallback((token: string) => setCaptchaToken(token), []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending") return;

    // The same check the route runs, so a typo is caught without a round trip.
    const check = checkEmail(email);
    if (!check.ok) {
      setState("error");
      setMessage(check.message ?? "Enter a valid email address.");
      return;
    }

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

  // Editing the address clears the complaint about the old one.
  const changeEmail = useCallback((value: string) => {
    setEmail(value);
    setState((s) => (s === "error" ? "idle" : s));
  }, []);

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

  return { email, setEmail: changeEmail, state, message, onToken, onSubmit, honeypot };
}
