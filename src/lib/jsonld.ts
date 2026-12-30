import { siteConfig } from "./site-config";
import { showCommentCount, showLikeCount } from "@/lib/engagement";
import type { Article, Author, Book, Series, Video } from "./content/types";
import { toIsoOffset } from "@/lib/dates";

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    // NewsMediaOrganization is the specific type Google expects from a news
    // publisher; it unlocks publisher rich results that plain Organization
    // does not.
    "@type": "NewsMediaOrganization",
    name: siteConfig.name,
    alternateName: siteConfig.alternateNames,
    url: siteConfig.url,
    logo: {
      "@type": "ImageObject",
      url: `${siteConfig.url}/icon.svg`,
    },
    description: siteConfig.description,
    areaServed: {
      "@type": "AdministrativeArea",
      name: "Northeastern Oklahoma",
    },
    founder: siteConfig.founders.map((person) => ({
      "@type": "Person",
      name: person.name,
      jobTitle: person.role,
    })),
    sameAs: Object.values(siteConfig.links),
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    // Google's site-name system reads name/alternateName from the homepage's
    // WebSite markup; listing the "The …" form tells it both searches mean us.
    name: siteConfig.name,
    alternateName: siteConfig.alternateNames,
    url: siteConfig.url,
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteConfig.url}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * `topics` are the author's beats (category names, e.g. "Politics",
 * "Faith") — they populate `knowsAbout`, which is one of the signals
 * Google's guidance points to for E-E-A-T on author/bio pages.
 */
export function personJsonLd(
  author: Author,
  topics: string[] = [],
  /**
   * The byline is an institution (a partner such as a university press
   * office), not a person: describe it as an Organization that is not part
   * of the newsroom, matching the "From our partners" label readers see.
   */
  { organization = false }: { organization?: boolean } = {}
) {
  const url = `${siteConfig.url}/author/${author.slug}`;
  if (organization) {
    return {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: author.name,
      description: author.bio,
      ...(author.photo ? { logo: new URL(author.photo, siteConfig.url).toString() } : {}),
      url,
      mainEntityOfPage: { "@type": "ProfilePage", "@id": url },
      sameAs: [author.website, ...Object.values(author.social)].filter(Boolean),
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: author.name,
    alternateName: author.username,
    jobTitle: author.role,
    description: author.bio,
    // Google requires an absolute URL here; stored photos are often
    // site-relative (`/authors/…`).
    image: {
      "@type": "ImageObject",
      url: new URL(author.photo, siteConfig.url).toString(),
      caption: `Portrait of ${author.name}`,
    },
    url,
    mainEntityOfPage: { "@type": "ProfilePage", "@id": url },
    email: author.email,
    ...(author.location ? { homeLocation: { "@type": "Place", name: author.location } } : {}),
    ...(topics.length > 0 ? { knowsAbout: topics } : {}),
    worksFor: {
      "@type": "NewsMediaOrganization",
      name: siteConfig.name,
      url: siteConfig.url,
    },
    sameAs: [author.website, ...Object.values(author.social)].filter(Boolean),
  };
}

export function articleJsonLd(
  article: Article,
  authors?: Author | Author[],
  commentCount = 0,
  series?: Series
) {
  // Partner (press) pieces are bylined to institutions, not people.
  const partner = article.contentType === "press";
  const guest = article.guest;
  const bylines = guest
    ? [{ "@type": "Person", name: guest.name, ...(guest.url ? { url: guest.url } : {}) }]
    : (Array.isArray(authors) ? authors : authors ? [authors] : []).map((a) => ({
        "@type": partner ? "Organization" : "Person",
        name: a.name,
        url: `${siteConfig.url}/author/${a.slug}`,
      }));
  /**
   * Likes and comments as `interactionStatistic`. Google reads these as
   * engagement signals on an article, and they cost nothing to emit since
   * both numbers are already on the page.
   */
  const interactions = [
    ...(showLikeCount(article.likeCount)
      ? [
          {
            "@type": "InteractionCounter",
            interactionType: "https://schema.org/LikeAction",
            userInteractionCount: article.likeCount,
          },
        ]
      : []),
    ...(showCommentCount(commentCount)
      ? [
          {
            "@type": "InteractionCounter",
            interactionType: "https://schema.org/CommentAction",
            userInteractionCount: commentCount,
          },
        ]
      : []),
  ];

  return {
    "@context": "https://schema.org",
    // schema.org has a dedicated type for opinion; press material stays a
    // NewsArticle, credited to its source (an Organization outside the
    // newsroom) here and in the visible "From our partners" label.
    "@type": article.contentType === "opinion" ? "OpinionNewsArticle" : "NewsArticle",
    headline: article.title.slice(0, 110), // Google truncates past 110 chars
    alternativeHeadline: article.subtitle,
    description: article.metaDescription || article.excerpt,
    image: [article.image],
    datePublished: toIsoOffset(article.publishedAt),
    // The editor-set "Updated" time when there is one: it is the revision
    // readers are told about, so it is the one search engines should see.
    dateModified: toIsoOffset(
      article.displayUpdatedAt ?? article.updatedAt ?? article.publishedAt
    ),
    articleSection: article.category,
    keywords: article.tags.join(", "),
    wordCount: article.wordCount,
    inLanguage: "en-US",
    isAccessibleForFree: true,
    // One byline as an object, several as an array — both are valid schema.org.
    author:
      bylines.length === 0
        ? { "@type": "Organization", name: siteConfig.name }
        : bylines.length === 1
          ? bylines[0]
          : bylines,
    ...(partner && article.contentSource
      ? { sourceOrganization: { "@type": "Organization", name: article.contentSource } }
      : {}),
    publisher: {
      "@type": "NewsMediaOrganization",
      name: siteConfig.name,
      logo: { "@type": "ImageObject", url: `${siteConfig.url}/icon.svg` },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${siteConfig.url}/article/${article.category}/${article.slug}`,
    },
    ...(series && article.series
      ? {
          isPartOf: {
            "@type": "CreativeWorkSeries",
            name: series.title,
            url: `${siteConfig.url}/series/${series.slug}`,
          },
          position: article.series.part,
        }
      : {}),
    ...(showCommentCount(commentCount) ? { commentCount } : {}),
    ...(interactions.length > 0 ? { interactionStatistic: interactions } : {}),
  };
}

export function collectionPageJsonLd(name: string, description: string, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url,
  };
}

export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function videoJsonLd(video: Video) {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: video.title,
    description: video.description,
    thumbnailUrl: [video.thumbnail],
    uploadDate: toIsoOffset(video.publishedAt),
    embedUrl: `https://www.youtube.com/embed/${video.youtubeId}`,
  };
}

export function bookJsonLd(book: Book, authorName?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Book",
    name: book.title,
    author: authorName ? { "@type": "Person", name: authorName } : undefined,
    image: book.cover,
    description: book.synopsis,
    datePublished: toIsoOffset(book.publishedAt),
  };
}
