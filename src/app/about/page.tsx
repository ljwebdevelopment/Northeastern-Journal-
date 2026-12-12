import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { getAuthorBySlug } from "@/lib/content/api";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { NewsletterSignup } from "@/components/shared/newsletter-signup";

export const metadata: Metadata = {
  title: "About",
  description:
    "Northeastern Journal is an independent newsroom for northeastern Oklahoma, founded by Cheryl Leeds and her grandson, Luke H. Johnson.",
  alternates: { canonical: `${siteConfig.url}/about` },
};

const CONTACT_EMAIL = "editor@northeasternjournal.com";

/*
 * The founders. Every line below comes from what the site already publishes
 * about them (their author profiles); add nothing here that isn't stated
 * there. Photos and profile links come from the author records, so they stay
 * current, and a card simply goes without them if a record is missing.
 */
const founders = [
  {
    slug: "cheryl-leeds",
    name: "Cheryl Leeds",
    role: "Co-Founder & Editor",
    bio: [
      "Cheryl Leeds is the Journal’s co-founder and editor. She writes as Cherokee Nana, the name readers know her by across social media, and has been writing for many years, across politics, culture, opinion, personal essay and memoir.",
      "She describes herself as deeply civic-minded, and believes meaningful progress begins with curiosity, respectful dialogue and a willingness to consider different perspectives.",
    ],
  },
  {
    slug: "luke-johnson",
    name: "Luke H. Johnson",
    role: "Co-Founder & Publisher",
    bio: [
      "Luke H. Johnson is the Journal’s co-founder and publisher: a 16-year-old author, journalist and political columnist from Tahlequah.",
      "His syndicated columns on media, politics, education and American culture, written from a Generation Z perspective, have run in newspapers in Oklahoma, Texas, New York, Pennsylvania, Illinois and West Virginia, and on Yahoo Life. He is the author of two nonfiction books, We’re All the Same and Becoming You.",
    ],
  },
] as const;

export default async function AboutPage() {
  const profiles = await Promise.all(founders.map((f) => getAuthorBySlug(f.slug)));

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: "About", href: "/about" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: "About", url: `${siteConfig.url}/about` },
            ])
          ),
        }}
      />

      {/* 1. Mission */}
      <header className="mx-auto max-w-3xl text-center">
        <p className="kicker">About the Journal</p>
        <h1 className="mt-3 text-balance font-serif text-4xl font-bold sm:text-5xl">
          Independent News for Northeastern Oklahoma
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          Northeastern Journal reports on northeastern Oklahoma for the people
          who live here, from the school board and city council to the
          neighbors and ideas that shape the region.
        </p>
      </header>

      {/* 2. Our story */}
      <section className="mx-auto mt-14 max-w-3xl space-y-5 text-base leading-relaxed text-foreground/90">
        <h2 className="font-serif text-2xl font-bold">Our Story</h2>
        <p>
          Northeastern Journal is a family project. It was founded by{" "}
          <strong className="font-semibold">Cheryl Leeds</strong> and her
          grandson, <strong className="font-semibold">Luke H. Johnson</strong>:
          two generations of writers who share a passion for learning, asking
          questions and encouraging thoughtful conversation.
        </p>
        <p>
          They still run it day to day, Cheryl as editor and Luke as publisher.
          They started it for a simple reason: the region deserved reporting
          that answered to its readers and to nobody else.
        </p>
      </section>

      {/* 3. The people */}
      <section className="mx-auto mt-14 max-w-3xl rounded-2xl border border-border bg-surface p-8">
        <h2 className="font-serif text-2xl font-bold">Who Runs the Journal</h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-2">
          {founders.map((person, i) => {
            const profile = profiles[i];
            const href = profile ? `/author/${profile.slug}` : null;
            return (
              <article key={person.slug}>
                {profile?.photo && (
                  <div className="relative mb-4 aspect-[4/5] w-32 overflow-hidden rounded-xl bg-surface-muted">
                    <Image
                      src={profile.photo}
                      alt={`Portrait of ${person.name}`}
                      fill
                      sizes="128px"
                      className="object-cover"
                    />
                  </div>
                )}
                <h3 className="font-serif text-lg font-bold">
                  {href ? (
                    <Link href={href} className="hover:text-accent">
                      {person.name}
                    </Link>
                  ) : (
                    person.name
                  )}
                </h3>
                <p className="mt-0.5 text-sm font-semibold text-muted">{person.role}</p>
                {person.bio.map((line) => (
                  <p key={line} className="mt-3 text-sm leading-relaxed text-foreground/85">
                    {line}
                  </p>
                ))}
                {href && (
                  <Link
                    href={href}
                    className="mt-3 inline-block text-sm font-semibold text-accent hover:underline"
                  >
                    Read {person.name.split(" ")[0]}’s work →
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. Independence */}
      <section className="mx-auto mt-14 max-w-3xl rounded-xl border border-border bg-surface p-6">
        <h2 className="font-serif text-xl font-bold">Independent</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          No chain owner, no outside newsroom setting our priorities. Editorial
          decisions are made here, by the people who live here.
        </p>
      </section>

      {/* 5. Contact */}
      <section className="mx-auto mt-14 max-w-3xl">
        <h2 className="font-serif text-2xl font-bold">Contact Us</h2>
        <p className="mt-3 text-base leading-relaxed text-foreground/90">
          Have a tip, or spotted something we got wrong? Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-accent hover:underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
          <li>
            <Link href="/contribute" className="text-accent hover:underline">
              Write for Us
            </Link>
          </li>
          <li>
            <Link href="/newsletter" className="text-accent hover:underline">
              Get the newsletter
            </Link>
          </li>
        </ul>
      </section>

      <div className="mt-16">
        <NewsletterSignup />
      </div>
    </div>
  );
}
