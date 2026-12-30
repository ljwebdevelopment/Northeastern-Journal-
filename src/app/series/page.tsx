import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticles, getSeries } from "@/lib/content/api";
import { isContentDegraded } from "@/lib/content/outage";
import { seriesCover, seriesHref, seriesProgress } from "@/lib/content/series";
import { siteConfig } from "@/lib/site-config";
import { socialImage, twitterMetadata } from "@/lib/social-image";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ServiceNotice } from "@/components/shared/service-notice";

export const revalidate = 300;

const TITLE = "Series";
const DESCRIPTION = `Reporting, columns and conversations told in parts, from the ${siteConfig.name}.`;
const URL = `${siteConfig.url}/series`;
const IMAGE = socialImage(null, "");

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: TITLE,
    description: DESCRIPTION,
    url: URL,
    images: [IMAGE],
  },
  twitter: twitterMetadata({ title: TITLE, description: DESCRIPTION, image: IMAGE }),
};

export default async function SeriesIndexPage() {
  const series = await getSeries();
  if (series.length === 0) {
    if ((await getArticles()).length === 0 && isContentDegraded()) return <ServiceNotice />;
    // Nothing published here yet — hide the page rather than show an empty one.
    notFound();
  }

  return (
    <div className="content-container py-10">
      <Breadcrumbs items={[{ name: TITLE, href: "/series" }]} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            collectionPageJsonLd(TITLE, DESCRIPTION, URL),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: TITLE, url: URL },
            ]),
          ]),
        }}
      />

      <header className="max-w-2xl">
        <p className="kicker">In parts</p>
        <h1 className="mt-2 font-serif text-4xl font-bold sm:text-5xl">{TITLE}</h1>
        <p className="mt-3 text-base text-muted">Stories told over more than one part.</p>
      </header>

      <ul className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        {series.map((s) => {
          const cover = seriesCover(s);
          return (
            <li key={s.id} className="group relative flex min-w-0 flex-col">
              {cover && (
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-surface-muted card-shadow">
                  <Image
                    src={cover.src}
                    alt={cover.alt}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>
              )}
              <h2 className="mt-4 break-words font-serif text-xl font-bold leading-snug">
                {/* The ::after makes the whole card the link's target. */}
                <Link
                  href={seriesHref(s.slug)}
                  className="transition-colors after:absolute after:inset-0 hover:text-brand"
                >
                  {s.title}
                </Link>
              </h2>
              {s.description && (
                <p className="mt-2 line-clamp-3 text-sm text-muted">{s.description}</p>
              )}
              <p className="mt-2.5 text-xs text-muted">{seriesProgress(s)}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
