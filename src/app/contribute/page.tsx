import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { getArticles, getAuthors } from "@/lib/content/api";
import { contributorWork } from "@/lib/content/contributor-work";
import { storyHref } from "@/components/home/front-page-story";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";

export const metadata: Metadata = {
  title: "Write for the Journal",
  description:
    "Pitch a story to the Northeastern Journal. We're an independent newsroom and our masthead is open to reporters, columnists, and photographers across northeastern Oklahoma.",
  alternates: { canonical: `${siteConfig.url}/contribute` },
};

const paths = [
  {
    title: "Reporting",
    body: "Local government, schools, courts, business, public safety. If you can cover a meeting and file clean copy, we want to talk.",
  },
  {
    title: "Columns & Opinion",
    body: "Argued perspective grounded in this region. We publish disagreement, including with us.",
  },
  {
    title: "Essays & Reflection",
    body: "Personal essay, memoir, reflection, criticism, and poetry. Writing that thinks out loud rather than argues a verdict — and doesn't have to be tied to the week's news.",
  },
  {
    title: "Photography",
    body: "Assignment work and standalone photo essays. Credit and a byline page of your own on every image.",
  },
  {
    title: "Community Voices",
    body: "You don't need a journalism background. Letters and first-person essays from readers run alongside staff reporting.",
  },
];

const faqs = [
  {
    question: "Do I need previous experience?",
    answer:
      "No. Contributors range from working journalists to residents writing about something they know well. Editors work with you on structure and sourcing.",
  },
  {
    question: "Do you pay contributors?",
    answer:
      "Rates depend on the assignment and the Journal's budget in a given month. Ask when you pitch and we'll be straight with you.",
  },
];

const PITCH_EMAIL = "editor@northeasternjournal.com";

/** What happens after you pitch, restating the process described above. */
const steps = [
  {
    title: "Send a pitch",
    body: `Email one paragraph to ${PITCH_EMAIL}: what the story is, why it matters here, and who you'd talk to. A finished draft isn't necessary.`,
  },
  {
    title: "Get a newsroom account",
    body: "If the pitch is a fit, you get a newsroom account with your own byline, profile page, and archive.",
  },
  {
    title: "Write in the browser",
    body: "You write and edit in the newsroom, right in your browser. Editors work with you on structure and sourcing.",
  },
  {
    title: "An editor reviews and publishes",
    body: "When the piece is ready, an editor reviews it and publishes it under your byline.",
  },
];

const guidelines = [
  {
    title: "Know where it comes from",
    body: "Tell us who you'd talk to and where your facts come from. An editor goes through the sourcing with you before anything runs.",
  },
  {
    title: "Opinion is labeled as opinion",
    body: "Pieces are labeled News, Opinion, or From the organization that sent them. Opinion pieces note that the views are the author's own.",
  },
];

/** The co-founders, named in "Meet the editors". */
const EDITOR_SLUGS = ["cheryl-leeds", "luke-johnson"];

/** How many contributor pieces "See our work" shows. */
const WORK_SHOWN = 4;

export default async function ContributePage() {
  const [articles, authors] = await Promise.all([getArticles(), getAuthors()]);
  const work = contributorWork(articles, WORK_SHOWN);
  const nameOf = new Map(authors.map((a) => [a.slug, a.name]));
  const editors = EDITOR_SLUGS.map((slug) => authors.find((a) => a.slug === slug)).filter(
    (a): a is NonNullable<typeof a> => Boolean(a)
  );

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "Write for the Journal", href: "/contribute" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            faqJsonLd(faqs),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "Write for the Journal", url: `${siteConfig.url}/contribute` },
            ]),
          ]),
        }}
      />

      <header className="mx-auto max-w-3xl text-center">
        <p className="kicker">Contribute</p>
        <h1 className="mt-3 text-balance font-serif text-4xl font-bold sm:text-5xl">
          Write for the Journal
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          Our masthead is open. If you report, write, or photograph in
          northeastern Oklahoma, there&apos;s room for your byline here.
        </p>
      </header>

      <section className="mx-auto mt-14 grid max-w-4xl gap-6 sm:grid-cols-2">
        {paths.map((p) => (
          <div key={p.title} className="rounded-xl border border-border bg-surface p-6">
            <h2 className="font-serif text-xl font-bold">{p.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
          </div>
        ))}
      </section>

      {work.length >= 3 && (
        <section aria-labelledby="work-heading" className="mx-auto mt-16 max-w-4xl">
          <h2 id="work-heading" className="font-serif text-2xl font-bold">
            See our work
          </h2>
          <p className="mt-2 text-sm text-muted">Recent pieces from contributors.</p>
          <ul className="mt-6 grid gap-x-8 sm:grid-cols-2">
            {work.map((a) => (
              <li key={a.slug} className="border-t border-border py-4">
                <Link href={storyHref(a)} className="group block">
                  <span className="block font-serif text-lg font-bold leading-snug group-hover:text-accent">
                    {a.title}
                  </span>
                  {nameOf.get(a.authorSlug) && (
                    <span className="mt-1 block text-sm text-muted">By {nameOf.get(a.authorSlug)}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="steps-heading" className="mx-auto mt-16 max-w-2xl">
        <h2 id="steps-heading" className="font-serif text-2xl font-bold">
          What happens after you pitch
        </h2>
        <ol className="mt-6 space-y-5">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-serif text-sm font-bold text-brand-foreground"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="guidelines-heading" className="mx-auto mt-16 max-w-2xl">
        <h2 id="guidelines-heading" className="font-serif text-2xl font-bold">
          Guidelines
        </h2>
        <ul className="mt-6 space-y-5">
          {guidelines.map((g) => (
            <li key={g.title}>
              <h3 className="font-semibold">{g.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{g.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <Link href="/standards" className="text-sm font-semibold text-accent hover:underline">
            Read our editorial standards →
          </Link>
        </p>
      </section>

      <section className="mx-auto mt-14 max-w-2xl rounded-2xl border border-border bg-brand px-8 py-10 text-center text-brand-foreground">
        <h2 className="font-serif text-2xl font-bold">Send us a pitch</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed opacity-90">
          One paragraph is enough: what the story is, why it matters here, and
          who you&apos;d talk to.
        </p>
        <a
          href={`mailto:${PITCH_EMAIL}?subject=Pitch%20for%20the%20Northeastern%20Journal`}
          className="mt-6 inline-flex min-h-11 items-center rounded-full border-2 border-background bg-background px-6 py-2.5 text-sm font-bold text-foreground transition-colors hover:border-brand-foreground hover:bg-transparent hover:text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-foreground"
        >
          {PITCH_EMAIL}
        </a>
      </section>

      {editors.length > 0 && (
        <section aria-labelledby="editors-heading" className="mx-auto mt-10 max-w-2xl">
          <h2 id="editors-heading" className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
            Meet the editors
          </h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            {editors.map((e) => (
              <li key={e.slug}>
                <Link href={`/author/${e.slug}`} className="group flex items-center gap-3">
                  <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-surface-muted">
                    <Image src={e.photo} alt="" fill sizes="40px" className="object-cover" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold group-hover:text-accent">{e.name}</span>
                    <span className="block text-xs text-muted">{e.role}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">
            The Journal&apos;s co-founders still run it day to day, Cheryl as
            editor and Luke as publisher.
          </p>
        </section>
      )}

      <section className="mx-auto mt-16 max-w-2xl">
        <h2 className="font-serif text-2xl font-bold">Questions</h2>
        <dl className="mt-6 space-y-6">
          {faqs.map((f) => (
            <div key={f.question}>
              <dt className="font-semibold">{f.question}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted">{f.answer}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-10 text-sm text-muted">
          Already have a newsroom account?{" "}
          <Link href="/login" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
