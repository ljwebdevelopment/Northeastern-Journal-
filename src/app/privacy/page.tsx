import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";

export const metadata: Metadata = {
  title: "Privacy & Email Policy",
  description:
    "How the Northeastern Journal handles reader data, newsletter subscriptions, and email consent.",
  alternates: { canonical: `${siteConfig.url}/privacy` },
};

/**
 * Plain-language privacy notice covering what the newsletter actually does.
 * It is written to be accurate about this implementation — double opt-in,
 * one-click unsubscribe, no third-party sharing — not as boilerplate.
 *
 * It is not legal advice. Have counsel review before relying on it for GDPR
 * or state-privacy-law compliance.
 */
export default function PrivacyPage() {
  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Privacy", href: "/privacy" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Privacy", url: `${siteConfig.url}/privacy` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-3xl">
        <p className="kicker">Policy</p>
        <h1 className="mt-3 font-serif text-4xl font-bold">Privacy &amp; Email</h1>
        <p className="mt-4 text-lg text-muted">
          What we collect, why, and how to make us stop.
        </p>
      </header>

      <div className="prose prose-neutral dark:prose-invert mx-auto mt-10 max-w-[38rem] prose-headings:font-serif">
        <h2>The short version</h2>
        <p>
          We collect an email address if you choose to subscribe to the
          newsletter, and a name and mailing address if you buy a print
          subscription. If you order an ad online, we also collect your
          business and contact details. If you donate online, we collect your name
          and email address. We do not sell, rent, or share subscriber data with
          advertisers or data brokers. Advertisers
          and donors have no say over what we report.
        </p>

        <h2>The newsletter</h2>
        <ul>
          <li>
            <strong>Double opt-in.</strong> When you enter your address we send
            one email asking you to confirm. Until you click that link, you
            receive nothing else. If you never confirm, the record sits unused.
          </li>
          <li>
            <strong>What we store.</strong> Your email address, an optional
            name, the date you subscribed, and — as evidence of consent, which
            anti-spam law requires us to keep — the IP address and browser the
            signup came from.
          </li>
          <li>
            <strong>Unsubscribing.</strong> Every email has a one-click
            unsubscribe link in the footer, and supports your mail app&apos;s
            own unsubscribe button. No sign-in, no survey, no delay.
          </li>
          <li>
            <strong>Deletion.</strong> Unsubscribing stops all mail. To have
            your record erased entirely rather than marked unsubscribed, email
            us and we&apos;ll delete it.
          </li>
        </ul>

        <h2>Print subscriptions</h2>
        <ul>
          <li>
            <strong>What we store.</strong> Your name, email address, mailing
            address, and the status of your subscription, so we can mail each
            month&apos;s paper and send you a receipt-style confirmation.
          </li>
          <li>
            <strong>Payments.</strong> Card payments are handled by{" "}
            <strong>Stripe</strong>. Your card number goes to Stripe, never to
            us, and we never see or store it.
          </li>
          <li>
            <strong>Changing or cancelling.</strong> The confirmation email has
            a link to manage your subscription, where you can update your
            address or card, or cancel. We only use your address to mail the
            paper.
          </li>
        </ul>

        <h2 id="advertisers">Advertisers</h2>
        <ul>
          <li>
            <strong>Before online ordering opens.</strong> While the button on
            our <a href="/advertise">Advertise page</a> says &ldquo;Coming
            soon&rdquo;, nothing you type or choose there is sent to us or
            saved. Images are previewed in your browser only.
          </li>
          <li>
            <strong>What we store once it opens.</strong> Your business name,
            contact name, email address, phone number if you give one, website
            link, ad images, and the ad and plan you chose, so we can review
            your ad, run it, and reach you about it. If you start an order but
            don&apos;t pay, we delete it, images included, after about a week.
          </li>
          <li>
            <strong>What the public sees.</strong> Your ad, your business name,
            and your website link. Your contact details stay private, and your
            images are stored privately until an editor approves the ad.
          </li>
          <li>
            <strong>Payments.</strong> Card payments are handled by{" "}
            <strong>Stripe</strong>. Your card number goes to Stripe, never to
            us, and we never see or store it. We keep a record of what you
            bought and whether your plan is active.
          </li>
        </ul>

        <h2 id="donors">Donors</h2>
        <ul>
          <li>
            <strong>Before online donations open.</strong> While the button on
            our <a href="/donate">Support the Journal page</a> says
            &ldquo;Coming soon&rdquo;, nothing you type or choose there is sent
            to us or saved.
          </li>
          <li>
            <strong>What we store once they open.</strong> Your name, email
            address, the amount and date of each donation, whether it is one
            time or monthly, and your message to the newsroom if you write one.
            We use this to send your receipts, keep our books, and read your
            message. If you start a donation but don&apos;t finish it, we delete
            it after about a week.
          </li>
          <li>
            <strong>Who sees it.</strong> Only the Journal&apos;s administrators.
            We don&apos;t publish donors&apos; names or messages.
          </li>
          <li>
            <strong>Payments.</strong> Card payments are handled by{" "}
            <strong>Stripe</strong>. Your card number goes to Stripe, never to
            us, and we never see or store it.
          </li>
          <li>
            <strong>Changing or cancelling.</strong> Every receipt for a monthly
            donation has a link to change your card or cancel.
          </li>
          <li>
            <strong>The newsletter.</strong> Donating doesn&apos;t sign you up.
            You join only if you check the box, and then we also keep the IP
            address and browser you used, as described above.
          </li>
          <li>
            <strong>Stopping fraud.</strong> We count recent attempts by IP
            address and email address, and <strong>Cloudflare Turnstile</strong>{" "}
            checks that you are a person.
          </li>
        </ul>

        <h2>Who processes your data</h2>
        <p>
          Email delivery is handled by <strong>Resend</strong>, print
          subscription, advertising, and donation payments by <strong>Stripe</strong>, and
          subscriber, advertiser, and donor records are stored in{" "}
          <strong>Supabase</strong> (Postgres). The site
          runs on <strong>Vercel</strong>. Each is a processor acting on our
          instructions; none of them receives your address for their own
          marketing.
        </p>

        <h2>Analytics</h2>
        <p>
          Our own traffic measurement is aggregate and does not identify
          individual readers.
        </p>

        <h2>What your browser remembers</h2>
        <p>
          After you sign up for the Sunday Letter, your browser keeps a small
          note (a cookie named <code>nej_subscribed</code> and a matching
          local-storage entry) that says only &ldquo;subscribed&rdquo;, so we
          stop asking you to sign up. If you close the sign-up invitation on a
          story, your browser remembers that for seven days. Neither holds
          your email address or anything else about you, and neither is
          shared with anyone.
        </p>

        <h2>Your rights</h2>
        <p>
          If you are in the EU or UK, GDPR gives you the right to access,
          correct, export, or erase the data we hold about you, and to withdraw
          consent at any time. Several US states grant similar rights. Email us
          and we will act on the request; we will not make you prove where you
          live first.
        </p>

        <h2>Contact</h2>
        <p>
          <a href="mailto:editor@northeasternjournal.com">
            editor@northeasternjournal.com
          </a>
          <br />
          {siteConfig.mailingAddress}
        </p>

        <p className="text-sm">
          <em>
            This notice describes our actual practice. It is not legal advice;
            if the Journal&apos;s data handling changes, this page changes with
            it.
          </em>
        </p>
      </div>
    </div>
  );
}
