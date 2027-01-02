import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getArticles,
  getArticlesByCategory,
  getCategory,
  getLiveSubcategories,
  paginate,
} from "@/lib/content/api";
import { isContentDegraded } from "@/lib/content/outage";
import { subcategoryHref } from "@/lib/content/subcategories";
import { siteConfig } from "@/lib/site-config";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/jsonld";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ArticleCard } from "@/components/article/article-card";
import { Pagination } from "@/components/shared/pagination";
import { SectionSponsorLine } from "@/components/shared/section-sponsor";
import { ServiceNotice } from "@/components/shared/service-notice";
import { SubcategoryLinks } from "@/components/shared/subcategory-links";

// Same reason as the section page: pagination reads `searchParams`.
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string; subcategory: string }>;

/** The section and subcategory, or null while nothing is published in it. */
async function load(params: Params) {
  const { slug, subcategory: subcategorySlug } = await params;
  const [category, subcategories] = await Promise.all([getCategory(slug), getLiveSubcategories()]);
  const subcategory = subcategories.find(
    (s) => s.category === category?.slug && s.slug === subcategorySlug
  );
  return category && subcategory ? { category, subcategory, subcategories } : null;
}

const describe = (name: string, section: string) =>
  `${name} stories from the ${section} section of the ${siteConfig.name}.`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = await load(params);
  if (!found) return {};
  const { category, subcategory } = found;
  return {
    title: `${subcategory.name} — ${category.name}`,
    description: describe(subcategory.name, category.name),
    alternates: {
      canonical: `${siteConfig.url}${subcategoryHref(category.slug, subcategory.slug)}`,
    },
  };
}

export default async function SubcategoryPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ page?: string }>;
}) {
  const [found, { page = "1" }] = await Promise.all([load(params), searchParams]);
  if (!found) {
    // An unreachable archive isn't an empty subcategory.
    if ((await getArticles()).length === 0 && isContentDegraded()) return <ServiceNotice />;
    notFound();
  }

  const { category, subcategory, subcategories } = found;
  const articles = (await getArticlesByCategory(category.slug)).filter(
    (a) => a.subcategory?.slug === subcategory.slug
  );
  const pageData = paginate(articles, Number(page));
  const href = subcategoryHref(category.slug, subcategory.slug);
  const url = `${siteConfig.url}${href}`;

  return (
    <div className="content-container py-10">
      <Breadcrumbs
        items={[
          { name: category.name, href: `/category/${category.slug}` },
          { name: subcategory.name, href },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            collectionPageJsonLd(subcategory.name, describe(subcategory.name, category.name), url),
            breadcrumbJsonLd([
              { name: "Home", url: siteConfig.url },
              { name: category.name, url: `${siteConfig.url}/category/${category.slug}` },
              { name: subcategory.name, url },
            ]),
          ]),
        }}
      />

      <header className="max-w-2xl">
        <p className="kicker">{category.name}</p>
        <h1 className="mt-2 font-serif text-4xl font-bold sm:text-5xl">{subcategory.name}</h1>
        <SectionSponsorLine category={category} />
      </header>
      <SubcategoryLinks
        category={category}
        subcategories={subcategories}
        current={subcategory.slug}
      />

      <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {pageData.items.map((a) => (
          <ArticleCard key={a.slug} article={a} />
        ))}
      </div>

      <Pagination page={pageData.page} pageCount={pageData.pageCount} basePath={href} />
    </div>
  );
}
