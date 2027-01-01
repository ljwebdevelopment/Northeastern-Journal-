import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";

export const metadata: Metadata = {
  title: "Our Standards",
  description:
    "How the Northeastern Journal works: who decides what runs, how news, opinion and outside material are labeled, advertising, and how we correct mistakes.",
  alternates: { canonical: `${siteConfig.url}/standards` },
};

/**
 * Every statement here describes how the site already works, so keep it in
 * step with the code it points to:
 *   - labels: src/lib/content/content-type.ts (no story is ever unlabeled)
 *   - faith note: OpinionNote in src/components/article/content-type-label.tsx
 *   - only editors publish: canPublish in src/lib/auth/roles-shared.ts
 *   - ads: the "Advertisement" label in src/components/shared/ad-slot.tsx and
 *     the Advertising section of /privacy
 *   - letters: the policy under src/components/shared/letter-form.tsx
 *   - corrections: the editor's Correction field, shown at the end of the
 *     story by src/components/article/correction-note.tsx (migration 0027)
 * Linked from the opinion note under articles and from /contribute.
 */
export default function StandardsPage() {
  const email = siteConfig.contactEmail;

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Standards", href: "/standards" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Standards", url: `${siteConfig.url}/standards` },
            ])
          ),
        }}
      />

      <header className="mx-auto max-w-3xl">
        <p className="kicker">Policy</p>
        <h1 className="mt-3 font-serif text-4xl font-bold">Our Standards</h1>
        <p className="mt-4 text-lg text-muted">
          How the Journal works, and what you can expect from what we publish.
        </p>
      </header>

      <div className="prose prose-neutral dark:prose-invert mx-auto mt-10 max-w-[38rem] prose-headings:font-serif">
        <h2>Independence</h2>
        <p>
          Northeastern Journal is independent. No chain owner, no outside
          newsroom setting our priorities. Editorial decisions are made here, by
          the people who live here.
        </p>
        <p>
          The Journal was founded by Cheryl Leeds and her grandson, Luke H.
          Johnson, and they still run it day to day: Cheryl as editor and Luke as
          publisher. <Link href="/about">More about the Journal</Link>.
        </p>

        <h2>News, opinion, and outside material</h2>
        <p>
          Every piece carries a label at the top, so you can tell reporting from
          argument and from material someone else supplied.
        </p>
        <ul>
          <li>
            <strong>News</strong>{" "}is the Journal&apos;s reporting.
          </li>
          <li>
            <strong>Opinion</strong>{" "}covers columns, editorials, personal essays,
            reflections, memoir, and faith essays. Opinion pieces note that the
            views are the author&apos;s own.
          </li>
          <li>
            <strong>From</strong>{" "}followed by an organization&apos;s name, such as
            &ldquo;From Northeastern State University,&rdquo; marks press
            releases and other material an outside organization sent us. It runs
            under that organization&apos;s byline.
          </li>
        </ul>

        <h2>Faith writing</h2>
        <p>
          The Northeastern Journal is an independent publication that respects
          all religions. Faith essays are opinion: the views expressed are the
          author&apos;s own and do not necessarily reflect those of the Northeastern
          Journal.
        </p>

        <h2>Who writes, and who publishes</h2>
        <p>
          Contributors range from working journalists to residents writing about
          something they know well. Editors work with writers on structure and
          sourcing, and only an editor can publish a piece. Anyone can
          send a column or news tip;{" "}
          <Link href="/contribute">here&apos;s how</Link>.
        </p>

        <h2>Advertising</h2>
        <p>
          The site shows ads from Google, each one labeled
          &ldquo;Advertisement.&rdquo; Advertisers have no say over what we
          report. How ads use cookies is explained in our{" "}
          <Link href="/privacy">privacy notice</Link>.
        </p>

        <h2 id="corrections">Corrections</h2>
        <p>
          We correct factual errors in everything we publish: news, opinion, and
          material from outside organizations.
        </p>
        <p>
          When we fix a factual error in a published story, we add a dated
          correction note at the end of the story that says what was wrong and
          what is right. Spelling, grammar, and style fixes that don&apos;t change
          any facts are made without a note. Every correction is also listed
          on our <Link href="/corrections">corrections page</Link>.
        </p>
        <p>
          Spotted something we got wrong, or have a tip? Email{" "}
          <a href={`mailto:${email}`}>{email}</a>.
        </p>

        <h2>Letters to the editor</h2>
        <p>
          You can <Link href="/letters/new">write to the editor</Link>. We read
          every letter. We publish a selection, may edit for length and clarity,
          and will contact you before printing yours. Published letters appear
          on our <Link href="/letters">letters page</Link>.
        </p>
      </div>
    </div>
  );
}
