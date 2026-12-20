import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { getArticles } from "@/lib/content/api";
import { formatDate, toIsoOffset } from "@/lib/dates";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Corrections",
  description:
    "Every correction the Northeastern Journal has made to a published story, newest first, with what was wrong and what is right.",
  alternates: { canonical: `${siteConfig.url}/corrections` },
};

/**
 * The public corrections log. Lists every article that carries a correction
 * note (the editor's Correction field, migration 0027), newest correction
 * first. Linked from the Corrections section of /standards.
 */
export default async function CorrectionsPage() {
  const corrected = (await getArticles())
    .filter((a) => !a.isDemo && a.correctionNote)
    .sort((a, b) =>
      (b.correctionAt ?? b.publishedAt).localeCompare(a.correctionAt ?? a.publishedAt)
    );
  const email = siteConfig.contactEmail;

  return (
    <div className="content-container py-10">
      <Breadcrumbs
        items={[
          { name: "Standards", href: "/standards" },
          { name: "Corrections", href: "/corrections" },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Standards", url: `${siteConfig.url}/standards` },
              { name: "Corrections", url: `${siteConfig.url}/corrections` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-3xl">
        <p className="kicker">Policy</p>
        <h1 className="mt-3 font-serif text-4xl font-bold">Corrections</h1>
        <p className="mt-4 text-lg text-muted">
          When we get a fact wrong, we fix it and say so. Every correction we
          have made to a published story is listed here, newest first. Read{" "}
          <Link href="/standards#corrections" className="underline hover:text-foreground">
            our corrections policy
          </Link>
          .
        </p>
      </header>

      <div className="mx-auto mt-10 max-w-[38rem]">
        {corrected.length === 0 ? (
          <p className="text-muted">No corrections have been published yet.</p>
        ) : (
          <ol className="divide-y divide-border border-y border-border">
            {corrected.map((a) => (
              <li key={a.slug} className="py-5">
                <p className="text-sm text-muted">
                  {a.correctionAt ? (
                    <>
                      Corrected{" "}
                      <time dateTime={toIsoOffset(a.correctionAt)}>{formatDate(a.correctionAt)}</time>
                    </>
                  ) : (
                    "Corrected"
                  )}
                </p>
                <h2 className="mt-1 font-serif text-xl font-semibold leading-snug">
                  <Link href={`/article/${a.category}/${a.slug}`} className="hover:text-accent">
                    {a.title}
                  </Link>
                </h2>
                <p className="mt-2 text-sm leading-relaxed">{a.correctionNote}</p>
              </li>
            ))}
          </ol>
        )}

        <p className="mt-8 text-sm text-muted">
          Spotted something we got wrong? Email{" "}
          <a href={`mailto:${email}`} className="underline hover:text-foreground">
            {email}
          </a>
          .
        </p>
      </div>
    </div>
  );
}
