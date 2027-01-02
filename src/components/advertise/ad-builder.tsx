"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { SecurityCheck } from "@/components/shared/checkout-security-check";
import { checkAdDetails, type AdDetailsField } from "@/lib/ads/details";
import { fileProblem, imageWarnings, sniffType, type AdSlotKind } from "@/lib/ads/files";
import {
  AD_PRICES,
  BOTH_MONTHLY_DISCOUNT,
  PLACEMENT_LABEL,
  PRINT_SIZES,
  annualSavings,
  formatDollars,
  includesPrint,
  includesSite,
  priceOf,
  sizeLabel,
  type AdChoice,
  type Billing,
  type Placement,
} from "@/lib/ads/pricing";
import { cn } from "@/lib/utils";
import { BrowserMockup } from "./browser-mockup";
import { ImageField, type PickedImage } from "./image-field";
import { NewspaperMockup, firstSpace, spaceSize, type SpaceId } from "./newspaper-mockup";

const PLACEMENTS: { id: Placement; title: string; text: string; badge?: string }[] = [
  { id: "site", title: "Site", text: "Your ad on northeasternjournal.com" },
  { id: "print", title: "Print", text: "Your ad in the monthly paper" },
  { id: "both", title: "Both", text: `Site and print together, $${BOTH_MONTHLY_DISCOUNT} a month off`, badge: "Best value" },
];

type ErrorKey = AdDetailsField | "siteFile" | "printFile";
type Errors = Partial<Record<ErrorKey, string>>;
const ERROR_ORDER: ErrorKey[] = ["businessName", "contactName", "email", "phone", "websiteUrl", "siteFile", "printFile"];

const per = (billing: Billing) => (billing === "monthly" ? "a month" : "a year");
const choiceCard =
  "relative flex cursor-pointer rounded-2xl border-2 border-border bg-surface transition-colors hover:border-accent/60 has-[:checked]:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/** Pixel size of an image file, by asking the browser to open it. */
function measure(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * The ad picker, form and live summary on /advertise.
 *
 * `checkoutOpen` comes from the server. While it is false this component
 * makes no network requests at all: images are previewed from the visitor's
 * own device and nothing they type leaves the page.
 */
export function AdBuilder({ checkoutOpen, contactEmail }: { checkoutOpen: boolean; contactEmail: string }) {
  const [placement, setPlacement] = useState<Placement>("print");
  const [space, setSpace] = useState<SpaceId>("quarter");
  const [billing, setBilling] = useState<Billing>("monthly");
  const [details, setDetails] = useState<Record<AdDetailsField, string>>({
    businessName: "", contactName: "", email: "", phone: "", websiteUrl: "",
  });
  const [images, setImages] = useState<Record<AdSlotKind, PickedImage | null>>({ site: null, print: null });
  const [sameImage, setSameImage] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const onToken = useCallback((token: string) => setCaptchaToken(token), []);
  const [attempt, setAttempt] = useState(0);

  const size = spaceSize(space);
  const site = includesSite(placement);
  const print = includesPrint(placement);
  const reuse = placement === "both" && sameImage;
  const choice: AdChoice =
    placement === "site" ? { placement, printSize: null, billing } : { placement, printSize: size, billing };
  const total = priceOf(choice);
  const savings = annualSavings(choice);
  const printImage = reuse ? images.site : images.print;

  // Preview addresses hold the file in memory until released.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const held = urls.current;
    return () => held.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const release = (image: PickedImage | null) => {
    if (!image?.url) return;
    URL.revokeObjectURL(image.url);
    urls.current.delete(image.url);
  };

  // Back from Stripe without paying. The page is static, so read it here.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("ad") === "canceled") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessage("No problem: you left checkout and haven't been charged.");
    }
  }, []);

  const setError = (key: ErrorKey, text?: string) => setErrors((e) => ({ ...e, [key]: text }));

  const latestPick = useRef({ site: 0, print: 0 });
  async function pick(kind: AdSlotKind, file: File) {
    const turn = ++latestPick.current[kind];
    const key: ErrorKey = `${kind}File`;
    const type = sniffType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    const problem = fileProblem(kind, { type, size: file.size });
    let url: string | null = null;
    let pixels: { width: number; height: number } | null = null;
    if (!problem && type !== "application/pdf") {
      url = URL.createObjectURL(file);
      urls.current.add(url);
      pixels = await measure(url);
    }
    const image: PickedImage | null = type && { file, type, url, width: pixels?.width ?? null, height: pixels?.height ?? null };
    // A newer choice was made while this one was being read.
    if (turn !== latestPick.current[kind]) return release(image);
    if (problem || !image || (url && !pixels)) {
      release(image);
      return setError(key, problem ?? "We couldn't open that image. Please try another file.");
    }
    setError(key);
    release(images[kind]);
    setImages((all) => ({ ...all, [kind]: image }));
  }
  function remove(kind: AdSlotKind) {
    latestPick.current[kind] += 1;
    release(images[kind]);
    setImages((all) => ({ ...all, [kind]: null }));
    setError(`${kind}File`);
    document.getElementById(`ad-${kind}File`)?.focus();
  }

  const warningsFor = (image: PickedImage | null, target: Parameters<typeof imageWarnings>[1]) =>
    image?.width && image.height ? imageWarnings({ width: image.width, height: image.height }, target) : [];
  const siteWarnings = warningsFor(images.site, { kind: "site" });
  const printWarnings = warningsFor(printImage, { kind: "print", size });

  function showErrors(found: Errors) {
    setErrors(found);
    const first = ERROR_ORDER.find((key) => found[key]);
    if (first) document.getElementById(`ad-${first}`)?.focus();
  }

  async function checkout(event: React.FormEvent) {
    event.preventDefault();
    if (!checkoutOpen || busy) return;
    setMessage(null);

    const checked = checkAdDetails(details, { needsWebsite: site });
    const found: Errors = checked.ok ? {} : { ...checked.errors };
    if (site && !images.site) found.siteFile = "Add the image for your site ad.";
    if (print && !reuse && !images.print) found.printFile = "Add the image for your print ad.";
    if (Object.keys(found).length > 0) return showErrors(found);

    setBusy(true);
    try {
      const post = async (path: string, body: unknown) => {
        const response = await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        return response.json();
      };
      const describe = (image: PickedImage | null) => image && { type: image.type, size: image.file.size };
      // The choices only, never a price: the server looks that up itself.
      const order = await post("/api/ads/order", {
        ...details,
        placement,
        printSize: choice.printSize,
        billing,
        sameImage: reuse,
        siteFile: site ? describe(images.site) : null,
        printFile: print && !reuse ? describe(images.print) : null,
        captchaToken,
      });
      if (!order.ok) {
        if (order.errors) showErrors(order.errors);
        setMessage(order.message);
        setCaptchaToken(""); // Each check works once.
        setAttempt((n) => n + 1);
        setBusy(false);
        return;
      }
      for (const { kind, url } of order.uploads as { kind: AdSlotKind; url: string }[]) {
        const image = images[kind]!;
        const sent = await fetch(url, { method: "PUT", headers: { "Content-Type": image.type }, body: image.file });
        if (!sent.ok) throw new Error("upload");
      }
      const payment = await post("/api/ads/checkout", { orderId: order.orderId, token: order.token });
      if (!payment.ok) {
        setMessage(payment.message);
        setCaptchaToken("");
        setAttempt((n) => n + 1);
        setBusy(false);
        return;
      }
      window.location.assign(payment.url);
    } catch {
      setMessage("Something went wrong and you haven't been charged. Please check your connection and try again.");
      setCaptchaToken("");
      setAttempt((n) => n + 1);
      setBusy(false);
    }
  }

  const field = (key: AdDetailsField, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <div>
      <label htmlFor={`ad-${key}`} className="text-sm font-semibold">{label}</label>
      <input
        id={`ad-${key}`}
        value={details[key]}
        onChange={(e) => {
          setDetails((d) => ({ ...d, [key]: e.target.value }));
          if (errors[key]) setError(key);
        }}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={[hint && `ad-${key}-hint`, errors[key] && `ad-${key}-error`].filter(Boolean).join(" ") || undefined}
        // 16px on phones, so iOS doesn't zoom in on focus.
        className="mt-1.5 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm"
        {...props}
      />
      {hint && <p id={`ad-${key}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {errors[key] && <p id={`ad-${key}-error`} className="mt-1 text-sm text-brand">{errors[key]}</p>}
    </div>
  );

  const buttonBase = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold";

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
      <div className="min-w-0 space-y-14">
        <fieldset>
          <legend className="font-serif text-2xl font-bold">Choose where your ad runs</legend>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {PLACEMENTS.map((p) => (
              <label key={p.id} className={cn(choiceCard, "flex-col p-5")}>
                <input
                  type="radio"
                  name="ad-placement"
                  value={p.id}
                  checked={placement === p.id}
                  onChange={() => setPlacement(p.id)}
                  className="sr-only"
                />
                <span className="flex items-center justify-between gap-2">
                  <span className="font-serif text-xl font-bold">{p.title}</span>
                  <Dot on={placement === p.id} />
                </span>
                <span className="mt-2 text-sm leading-relaxed text-muted">{p.text}</span>
                <span className="mt-3 text-sm font-semibold">
                  {p.id === "site"
                    ? `${formatDollars(AD_PRICES.site[billing])} ${per(billing)}`
                    : `From ${formatDollars(AD_PRICES[p.id].business_card[billing])} ${per(billing)}`}
                </span>
                {p.badge && (
                  <span className="mt-3 self-start rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                    {p.badge}
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>

        {print && (
          <section aria-labelledby="ad-size-heading">
            <h2 id="ad-size-heading" className="font-serif text-2xl font-bold">Pick your print size</h2>
            <p className="mt-2 text-sm text-muted">
              Select a space on the page, or choose from the list below it.
              {placement === "both" && " Prices here include your site ad."}
            </p>
            <div className="mt-6">
              <NewspaperMockup
                placement={placement as "print" | "both"}
                billing={billing}
                selected={space}
                onSelect={setSpace}
                artwork={printImage && { url: printImage.url, name: printImage.file.name }}
              />
            </div>
            <fieldset className="mt-6">
              <legend className="text-sm font-semibold">Print ad size</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {PRINT_SIZES.map((s) => (
                  <label key={s.id} className={cn(choiceCard, "min-h-12 items-center gap-3 rounded-xl px-4 text-sm")}>
                    <input
                      type="radio"
                      name="ad-size"
                      value={s.id}
                      checked={size === s.id}
                      onChange={() => setSpace(firstSpace(s.id))}
                      className="h-4 w-4 accent-brand outline-none"
                    />
                    <span className="flex-1 font-medium">{s.label}</span>
                    <span>{formatDollars(AD_PRICES[placement as "print" | "both"][s.id][billing])} {per(billing)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
        )}

        {site && (
          <section aria-labelledby="ad-site-heading">
            <h2 id="ad-site-heading" className="font-serif text-2xl font-bold">Your ad on the site</h2>
            <p className="mt-2 text-sm text-muted">One 300 x 250 ad, shown below stories.</p>
            <div className="mt-6">
              <BrowserMockup imageUrl={images.site?.url ?? null} />
            </div>
          </section>
        )}

        <fieldset>
          <legend className="font-serif text-2xl font-bold">Choose how you pay</legend>
          <div className="mt-6 inline-grid w-full max-w-md grid-cols-2 gap-1 rounded-2xl border border-border bg-surface-muted p-1">
            {(["monthly", "annual"] as const).map((b) => (
              <label
                key={b}
                className="flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl px-2 py-2 text-center text-sm font-semibold has-[:checked]:bg-brand has-[:checked]:text-brand-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input type="radio" name="ad-billing" value={b} checked={billing === b} onChange={() => setBilling(b)} className="sr-only" />
                {b === "monthly" ? "Monthly" : "Annual"}
                {b === "annual" && <span className="text-xs font-normal">2 months free</span>}
              </label>
            ))}
          </div>
        </fieldset>

        {/* No `name` attributes on these fields: even without JavaScript they can't be submitted anywhere. */}
        <form id="ad-form" noValidate onSubmit={checkout} aria-labelledby="ad-details-heading">
          <h2 id="ad-details-heading" className="font-serif text-2xl font-bold">Your ad details</h2>
          <p className="mt-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-relaxed">
            {checkoutOpen ? (
              <>Your details and images are sent to us when you continue to payment. Our <a href="/privacy#advertisers" className="underline">privacy notice</a> explains what we keep.</>
            ) : (
              <>Online ordering isn&apos;t open yet, so nothing you type or choose here is sent or saved. Images are previewed in your browser only.</>
            )}
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {field("businessName", "Business name", { autoComplete: "organization" })}
            {field("contactName", "Contact name", { autoComplete: "name" })}
            {field("email", "Email", { type: "email", autoComplete: "email" })}
            {field("phone", "Phone (optional)", { type: "tel", autoComplete: "tel" })}
            {site && (
              <div className="sm:col-span-2">
                {field("websiteUrl", "Website link", { inputMode: "url", autoComplete: "url", autoCapitalize: "none", spellCheck: false }, "Where your site ad goes when someone selects it.")}
              </div>
            )}
          </div>
          <div className="mt-6 space-y-6">
            {site && (
              <ImageField
                kind="site"
                label={print ? "Site ad image" : "Ad image"}
                hint="JPG or PNG, up to 20 MB. 300 x 250 pixels or larger in the same shape."
                image={images.site}
                error={errors.siteFile}
                warnings={siteWarnings}
                onPick={(file) => pick("site", file)}
                onRemove={() => remove("site")}
              />
            )}
            {placement === "both" && (
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input type="checkbox" checked={sameImage} onChange={(e) => setSameImage(e.target.checked)} className="h-5 w-5 accent-brand" />
                Use the same image in print
              </label>
            )}
            {reuse && printWarnings.length > 0 && (
              <div role="status" className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">
                <p className="font-semibold">In print:</p>
                {printWarnings.map((w) => <p key={w}>{w}</p>)}
              </div>
            )}
            {print && !reuse && (
              <ImageField
                kind="print"
                label={site ? "Print ad image" : "Ad image"}
                hint="JPG, PNG, or PDF, up to 20 MB."
                image={images.print}
                error={errors.printFile}
                warnings={printWarnings}
                onPick={(file) => pick("print", file)}
                onRemove={() => remove("print")}
              />
            )}
          </div>
          <p className="mt-6 text-sm font-medium">We review every ad before it runs.</p>
        </form>
      </div>

      <aside aria-labelledby="ad-summary-heading" className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border-2 border-accent bg-surface p-6">
          <h2 id="ad-summary-heading" className="font-serif text-2xl font-bold">Order summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <Row label="Placement" value={PLACEMENT_LABEL[placement]} />
            {print && <Row label="Print size" value={sizeLabel(size)} />}
            {site && <Row label="Site ad" value="300 x 250" />}
            <Row label="Billing" value={billing === "monthly" ? "Monthly" : "Annual"} />
            <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
              <dt className="font-semibold">Total</dt>
              <dd data-testid="ad-total">
                <span className="font-serif text-3xl font-bold">{formatDollars(total)}</span>{" "}
                <span className="text-muted">{per(billing)}</span>
              </dd>
            </div>
          </dl>
          <p data-testid="ad-savings" className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-sm font-semibold">
            {billing === "annual"
              ? `You save ${formatDollars(savings)} a year`
              : `Pay yearly and save ${formatDollars(savings)} a year`}
          </p>
          <p className="sr-only" aria-live="polite">
            {`${PLACEMENT_LABEL[placement]}${print ? `, ${sizeLabel(size)}` : ""}. Total ${formatDollars(total)} ${per(billing)}.`}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Plans renew {billing === "monthly" ? "monthly" : "yearly"} until canceled.
          </p>

          {checkoutOpen && (
            <div className="mt-4">
              <SecurityCheck key={attempt} onToken={onToken} />
            </div>
          )}
          <div className="mt-5">
            {checkoutOpen ? (
              <button type="submit" form="ad-form" aria-disabled={busy} className={cn(buttonBase, "bg-accent text-accent-foreground hover:opacity-90", busy && "opacity-60")}>
                {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {busy ? "Sending your ad…" : "Continue to payment"}
              </button>
            ) : (
              // `aria-disabled` keeps it reachable, so screen readers announce it as unavailable.
              <button
                type="button"
                aria-disabled="true"
                aria-describedby="ad-closed-note"
                className={cn(buttonBase, "cursor-not-allowed border border-dashed border-foreground/60 bg-surface-muted text-foreground")}
              >
                Coming soon
              </button>
            )}
          </div>
          {!checkoutOpen && (
            <p id="ad-closed-note" className="mt-3 text-sm leading-relaxed">
              Online payment is almost ready. Want to reserve a spot? Email{" "}
              <a href={`mailto:${contactEmail}`} className="font-semibold text-accent underline underline-offset-2 [overflow-wrap:anywhere]">
                {contactEmail}
              </a>
              .
            </p>
          )}
          <p role="alert" className={cn("text-sm text-brand", message && "mt-3")}>{message}</p>
        </div>
      </aside>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

function Dot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
        on ? "border-accent bg-accent text-accent-foreground" : "border-border"
      )}
    >
      {on && <Check className="h-4 w-4" strokeWidth={3} />}
    </span>
  );
}
