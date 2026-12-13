import type { Metadata } from "next";
import { Inter, Source_Serif_4, UnifrakturMaguntia } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { SearchShortcut } from "@/components/layout/search-shortcut";
import { siteConfig } from "@/lib/site-config";
import { socialImage, twitterMetadata } from "@/lib/social-image";
import { organizationJsonLd, websiteJsonLd } from "@/lib/jsonld";
import { buildFooterColumns, buildNav } from "@/lib/navigation";
import { ADSENSE_CLIENT } from "@/lib/ads";
import { Analytics } from "@vercel/analytics/next";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  display: "swap",
});

// Nameplate only. A Sunday broadsheet sets its name in blackletter.
const blackletter = UnifrakturMaguntia({
  variable: "--font-unifraktur",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const defaultShareImage = socialImage(siteConfig.ogImage, `${siteConfig.name} — ${siteConfig.tagline}`);

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
    url: siteConfig.url,
    images: [defaultShareImage],
  },
  twitter: twitterMetadata({
    title: siteConfig.name,
    description: siteConfig.description,
    image: defaultShareImage,
  }),
  alternates: {
    canonical: siteConfig.url,
    types: {
      "application/rss+xml": `${siteConfig.url}/rss.xml`,
      "application/atom+xml": `${siteConfig.url}/atom.xml`,
    },
  },
  // src/app/favicon.ico is picked up by Next automatically as the fallback
  // for browsers without SVG favicon support (Safari, older Edge).
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport = {
  themeColor: "#f6f2e9",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [nav, footerColumns] = await Promise.all([buildNav(), buildFooterColumns()]);

  return (
    <html
      lang="en"
      className={`${inter.variable} ${sourceSerif.variable} ${blackletter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="google-adsense-account" content="ca-pub-4801215202346387" />
        {/* AdSense loader. A plain async tag (not next/script) so it is in the
            server HTML, which is where AdSense's site verification looks. */}
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {/* Light only: there is no dark mode or theme switch. Forcing the theme
            keeps a reader's system dark setting (or a choice saved before the
            switch was removed) from turning the site dark. */}
        <ThemeProvider attribute="class" forcedTheme="light" enableSystem={false}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-brand focus:px-4 focus:py-2 focus:text-brand-foreground"
          >
            Skip to content
          </a>
          <Header nav={nav} />
          <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
            {children}
          </main>
          <Footer columns={footerColumns} />
          <BackToTop />
          <SearchShortcut />
        </ThemeProvider>
        <Analytics />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([organizationJsonLd(), websiteJsonLd()]),
          }}
        />
      </body>
    </html>
  );
}
