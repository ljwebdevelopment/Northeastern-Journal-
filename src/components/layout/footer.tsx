import Link from "next/link";
import { Facebook, Instagram } from "lucide-react";
import {
  BlueskyIcon,
  SubstackIcon,
  XIcon,
} from "@/components/icons/brand-icons";
import { siteConfig } from "@/lib/site-config";
import { siteYear } from "@/lib/dates";
import type { NavItem } from "@/lib/navigation";

export function Footer({
  columns,
}: {
  columns: { title: string; links: NavItem[] }[];
}) {
  return (
    <footer data-site-footer className="border-t border-border bg-surface">
      {/* Phones: masthead and Contact span the width, link lists pair up two
          to a row. Desktop: masthead + Contact, then up to three lists. */}
      <div className="content-container grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10 lg:py-14">
        <div className="col-span-2 lg:col-span-1">
          <p className="font-serif text-xl font-bold text-foreground">
            Northeastern <span className="text-accent">Journal</span>
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            {siteConfig.tagline}
          </p>
          <div className="mt-5 flex gap-3">
            {[
              { href: siteConfig.links.substack, icon: SubstackIcon, label: "Substack" },
              { href: siteConfig.links.bluesky, icon: BlueskyIcon, label: "Bluesky" },
              { href: siteConfig.links.facebook, icon: Facebook, label: "Facebook" },
              { href: siteConfig.links.instagram, icon: Instagram, label: "Instagram" },
              { href: siteConfig.links.x, icon: XIcon, label: "X" },
            ].map(({ href, icon: Icon, label }) => (
              <a
                key={label}
                href={href}
                aria-label={label}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground/70 transition-colors hover:border-accent hover:text-accent"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </a>
            ))}
          </div>

          <nav aria-label="Contact" className="mt-8">
            <h3 className="kicker">Contact</h3>
            <p className="mt-3 text-sm text-muted">
              Tips and corrections:{" "}
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="font-semibold text-foreground [overflow-wrap:anywhere] hover:text-accent"
              >
                {siteConfig.contactEmail}
              </a>
            </p>
            <ul className="mt-1 flex flex-wrap gap-x-5 text-sm">
              {[
                { label: "About", href: "/about" },
                { label: "Write for Us", href: "/contribute" },
                { label: "Advertise With Us", href: "/advertise" },
                { label: "Support the Journal", href: "/donate" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-block py-1.5 text-muted transition-colors hover:text-accent"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="kicker">{col.title}</h3>
            <ul className="mt-3 space-y-0.5 lg:mt-4 lg:space-y-1">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-block py-1.5 text-sm text-muted transition-colors hover:text-accent lg:py-0.5"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="content-container flex flex-col items-center justify-between gap-2 py-6 text-xs text-muted sm:flex-row">
          <p className="text-center sm:text-left">
            &copy; {siteYear()} {siteConfig.name}. Independent
            local journalism for northeastern Oklahoma.
          </p>
          <div className="flex flex-wrap justify-center gap-x-5">
            {[
              { label: "Search", href: "/search" },
              { label: "Standards", href: "/standards" },
              { label: "Privacy", href: "/privacy" },
              { label: "Editor Sign In", href: "/login" },
            ].map((link) => (
              <Link key={link.href} href={link.href} className="py-1.5 hover:text-accent">
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
