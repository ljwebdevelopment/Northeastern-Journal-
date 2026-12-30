import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getArticles, getSeries, getSeriesBySlug } from "@/lib/content/api";
import { isContentDegraded } from "@/lib/content/outage";
import { partLabel, seriesCover, seriesHref, seriesProgress } from "@/lib/content/series";
import { siteConfig } from "@/lib/site-config";
import { socialImage, twitterMetadata } from "@/lib/social-image";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/jsonld";
import { ArticleCard } from "@/components/article/article-card";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ServiceNotice } from "@/components/shared/service-notice";
import type { SeriesWithParts } from "@/lib/content/types";

export const revalidate = 300;
export const dynamicParams = true;

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  return (await getSeries()).map((s) => ({ slug: s.slug }));
}

const describe = (s: SeriesWithParts) =>
  s.description || `Every part of ${s.title}, a series from the ${siteConfig.name}.`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const series = await getSeriesBySlug((await params).slug);
  if (!series) return {};
  const url = `${siteConfig.url}${seriesHref(series.slug)}`;
  const cover = seriesCover(series);
  const image = socialImage(cover?.src, cover?.alt || series.title, { width: 1200, height: 800 });
  const description = describe(series);
  return {
    title: series.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      title: series.title,
      description,
      url,
      images: [image],
    },
    twitter: twitterMetadata({ title: series.title, description, image }),
  };
}

export default async function SeriesPage({ params }: { params: Params }) {
  const series = await getSeriesBySlug((await params).slug);
  if (!series) {
    // An unreachable archive isn't a missing series.
    if ((await getArticles()).length === 0 && isContentDegraded()) return <ServiceNotice />;
    notFound();
  }

  const href = seriesHref(series.slug);
  const url = `${siteConfig.url}${href}`;
  const cover = seriesCover(series);

  return (
    <div className="content-container py-10">
      <Breadcrumbs
        items={[
          // An archived series isn't on the list, and the list may be empty.
          ...(series.archived ? [] : [{ name: "Series", href: "/series" }]),
          { name: series.title, href },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            collectionPageJsonLd(series.title, describe(series), url),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              ...(series.archived ? [] : [{ name: "Series", url: `${siteConfig.url}/series` }]),
              { name: series.title, url },
            ]),
          ]),
        }}
      />

      <div className="mx-auto max-w-4xl">
        <header>
          <p className="kicker">Series</p>
          <h1 className="mt-2 text-balance break-words font-serif text-4xl font-bold sm:text-5xl">
            {series.title}
          </h1>
          {series.description && (
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
              {series.description}
            </p>
          )}
          <p className="mt-3 text-sm text-muted">{seriesProgress(series)}</p>
        </header>

        {cover && (
          <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-2xl bg-surface-muted">
            <Image
              src={cover.src}
              alt={cover.alt}
              fill
              priority
              sizes="(min-width: 1024px) 900px, 100vw"
              className="object-cover"
            />
          </div>
        )}

        <section aria-labelledby="parts-heading" className="mt-12">
          <h2 id="parts-heading" className="sr-only">
            Parts in this series
          </h2>
          <ul className="space-y-10">
            {series.parts.map((a) => (
              <li key={a.slug}>
                <p className="mb-3 border-t border-border pt-4 text-sm font-semibold">
                  {partLabel(a.series!.part, series.plannedParts)}
                </p>
                <ArticleCard article={a} variant="horizontal" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
