import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getAuthorsBySlugs, getNewsletterIssues } from "@/lib/content/api";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";

export const metadata: Metadata = {
  title: "Newsletter",
  description: "Subscribe to the Sunday Letter, the Northeastern Journal's weekly newsletter, and browse the issue archive.",
  alternates: { canonical: `${siteConfig.url}/newsletter` },
};

/** The people who write the Sunday Letter, in the order they're named. */
const WRITER_SLUGS = ["cheryl-leeds", "luke-johnson"];

/** Issues listed on this page; the rest are one click away in the archive. */
const ISSUES_LISTED = 10;

/** What every issue carries, matching the sections of the email itself. */
const INSIDE = [
  "A short note from the newsroom about the week's stories.",
  "The Lead, followed by the week's new stories, from politics and opinion to campus news from NSU and RSU.",
  "What Readers Are Reading: the stories people on the site are reading most.",
];

export default async function NewsletterPage() {
  const [issues, writers] = await Promise.all([
    // Sent issues, newest first, so the list is current the moment one goes out.
    getNewsletterIssues(),
    getAuthorsBySlugs(WRITER_SLUGS),
  ]);
  const latest = issues[0];
  const listed = issues.slice(0, ISSUES_LISTED);

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Newsletter", href: "/newsletter" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Newsletter", url: `${siteConfig.url}/newsletter` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-2xl text-center">
        <p className="kicker">Newsletter</p>
        <h1 className="mt-2 font-serif text-4xl font-bold sm:text-5xl">The Sunday Letter</h1>
        <p className="mt-3 text-base text-muted">
          One weekly email from the Northeastern Journal newsroom, delivered
          Sunday mornings.
        </p>
        <p className="mt-3 text-sm">
          The Sunday Letter is included free with every Online subscription.{" "}
          <Link href="/subscribe" className="font-semibold text-accent hover:underline">
            See all plans <span aria-hidden="true">→</span>
          </Link>
        </p>
        {latest && (
          <p className="mt-4">
            <Link
              href={`/newsletter/${latest.slug}`}
              className="text-sm font-semibold text-accent hover:underline"
            >
              Read the latest issue →
            </Link>
            <span className="mt-0.5 block text-xs text-muted">{latest.title}</span>
          </p>
        )}
      </header>

      <div className="mx-auto mt-10 grid max-w-4xl gap-10 md:grid-cols-[1fr_minmax(0,26rem)] md:items-start">
        <div>
          <section aria-labelledby="inside-heading">
            <h2 id="inside-heading" className="font-serif text-xl font-bold">
              What&apos;s inside each week
            </h2>
            <ul className="mt-4 space-y-3">
              {INSIDE.map((line) => (
                <li key={line} className="flex gap-3 text-sm leading-relaxed">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {line}
                </li>
              ))}
            </ul>
          </section>

          {writers.length > 0 && (
            <section aria-labelledby="writers-heading" className="mt-8 border-t border-border pt-6">
              <h2 id="writers-heading" className="font-serif text-xl font-bold">
                Who writes it
              </h2>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-4">
                {writers.map((w) => (
                  <li key={w.slug}>
                    <Link href={`/author/${w.slug}`} className="group flex items-center gap-3">
                      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-surface-muted">
                        <Image src={w.photo} alt="" fill sizes="48px" className="object-cover" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold group-hover:text-accent">{w.name}</span>
                        <span className="block text-xs text-muted">{w.role}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Keeps its trust lines: one-click unsubscribe, never sold or
            shared, and the privacy notice link. */}
        {/* The page's own H1 and subtitle already introduce the letter. */}
        <NewsletterSignup source="newsletter-page" showIntro={false} />
      </div>

      {listed.length > 0 && (
        <section aria-labelledby="issues-heading" className="mx-auto mt-16 max-w-4xl border-t border-border pt-10">
          <div className="flex items-end justify-between">
            <h2 id="issues-heading" className="font-serif text-2xl font-bold">
              Past Issues
            </h2>
            {issues.length > listed.length && (
              <Link href="/newsletter/archive" className="text-sm font-semibold text-accent hover:underline">
                Full archive
              </Link>
            )}
          </div>
          <ul className="mt-4 divide-y divide-border">
            {listed.map((issue) => (
              <li key={issue.slug}>
                <Link href={`/newsletter/${issue.slug}`} className="group block py-4">
                  <p className="kicker">Issue No. {issue.issueNumber}</p>
                  <h3 className="mt-1 font-serif text-lg font-bold group-hover:text-accent">{issue.title}</h3>
                  {issue.summary && <p className="mt-1 text-sm text-muted">{issue.summary}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
