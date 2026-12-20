/**
 * "This browser has subscribed to the Sunday Letter." Browser-only.
 *
 * Readers don't sign in, so a successful signup from any form on the site
 * (the inline form, the panel, /subscribe, the article popup) is remembered
 * here, and forms and the popup hide themselves for subscribers.
 *
 * Kept two ways, both holding only "1", never the email address:
 *   - localStorage `nj:subscribed` (the original signal)
 *   - first-party cookie `nej_subscribed`, one year, so the server could
 *     read it later if a page ever needs to
 * Either one counts. A subscriber on a new device or browser looks like a
 * new reader until they sign up there (the signup says "already subscribed").
 */

const SUBSCRIBED_KEY = "nj:subscribed";
const SUBSCRIBED_COOKIE = "nej_subscribed";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function rememberSubscribed(): void {
  try {
    localStorage.setItem(SUBSCRIBED_KEY, "1");
  } catch {
    // Private mode or storage disabled: the cookie below still works.
  }
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SUBSCRIBED_COOKIE}=1; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // Cookies disabled: nothing more to do.
  }
}

export function readSubscribed(): boolean {
  try {
    if (localStorage.getItem(SUBSCRIBED_KEY) === "1") return true;
  } catch {
    // Fall through to the cookie.
  }
  try {
    return document.cookie.split(/;\s*/).includes(`${SUBSCRIBED_COOKIE}=1`);
  } catch {
    return false;
  }
}
