import type { NextConfig } from "next";
import { RETIRED_SECTIONS } from "./src/lib/content/sections";

/**
 * Supabase Storage serves uploaded images from the project's own hostname, so
 * it has to be allowed explicitly. Derived from the env var rather than
 * hard-coded, so the same config works across projects and preview branches.
 */
const supabaseHostname = (() => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
})();

/**
 * Local development against `supabase start`, which serves Storage over plain
 * http on 127.0.0.1. Only then: allow that host over http and let the image
 * optimizer fetch from a loopback address (Next refuses local IPs by default).
 * Never true in production, where Storage is the project's https host.
 */
const localSupabase = (() => {
  if (process.env.NODE_ENV !== "development") return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const isLocal = ["127.0.0.1", "localhost"].includes(parsed.hostname);
    return isLocal && parsed.protocol === "http:" ? parsed : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // Pin the workspace root. Without it Turbopack walks up and can pick a
  // lockfile outside the project.
  turbopack: {
    root: __dirname,
  },

  images: {
    remotePatterns: [
      ...(supabaseHostname
        ? [
            {
              protocol: "https" as const,
              hostname: supabaseHostname,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      ...(localSupabase
        ? [
            {
              protocol: "http" as const,
              hostname: localSupabase.hostname,
              port: localSupabase.port,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      // Placeholder archive imagery, retired once the CMS is populated.
      { protocol: "https" as const, hostname: "picsum.photos" },
      { protocol: "https" as const, hostname: "img.youtube.com" },
    ],
    formats: ["image/avif", "image/webp"],
    // Article leads render at ~900px; everything else is cards and avatars.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [40, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    ...(localSupabase ? { dangerouslyAllowLocalIP: true } : {}),
  },

  poweredByHeader: false,
  compress: true,

  async redirects() {
    // Retired sections (migration 0023) point at the section that took in
    // their stories, and so do articles filed under them. A story moved on
    // its own (not with its whole section) is redirected by the article
    // page, which knows each story's current section.
    // 301 rather than Next's default 308: same meaning to search engines,
    // and the code every SEO tool expects for a moved page.
    const sections = Object.entries(RETIRED_SECTIONS).flatMap(([from, to]) => [
      { source: `/category/${from}`, destination: `/category/${to}`, statusCode: 301 as const },
      {
        source: `/article/${from}/:slug`,
        destination: `/article/${to}/:slug`,
        statusCode: 301 as const,
      },
    ]);
    // The Next Generation page was removed; anyone looking for it is
    // looking for a way to write for the Journal.
    const removedPages = [
      { source: "/next-generation", destination: "/contribute", statusCode: 301 as const },
      { source: "/next-generation/:path*", destination: "/contribute", statusCode: 301 as const },
    ];
    return [...sections, ...removedPages];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
