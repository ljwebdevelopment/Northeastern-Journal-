"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useRef, useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import type { NavItem } from "@/lib/navigation";
import { Weather } from "@/components/layout/weather";
import { NjMark } from "@/components/layout/nj-mark";
import { cn } from "@/lib/utils";
import { formatWeekdayDate, siteDateKey } from "@/lib/dates";
import { useClientNow } from "@/components/shared/relative-time";

/**
 * Today's date in Oklahoma, filled in by the browser.
 *
 * The masthead is part of every cached page, some of them static for days,
 * so a date rendered on the server would be whatever day the page was built,
 * and in UTC besides. The server renders a blank of the same height instead.
 */
function TodayLabel() {
  const now = useClientNow();
  if (now === null) return <span aria-hidden="true">&nbsp;</span>;
  return <time dateTime={siteDateKey(now)}>{formatWeekdayDate(now)}</time>;
}

export function Header({ nav }: { nav: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return <MastheadHeader nav={nav} open={open} setOpen={setOpen} pathname={pathname} />;
}

function MobileNav({
  nav,
  open,
  setOpen,
  pathname,
}: {
  nav: NavItem[];
  open: boolean;
  setOpen: (open: boolean) => void;
  pathname: string | null;
}) {
  return (
    <nav
      aria-label="Mobile primary"
      className={cn(
        "grid overflow-hidden border-t border-border transition-[grid-template-rows] duration-300 lg:hidden",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr] border-t-0"
      )}
    >
      {/* Links exist only while the menu is open. Collapsed but present, they
          were a second copy of the section links in the page: read out by
          screen readers, shown as a bare text row in reader views and link
          previews, and visible for a moment before the styles loaded. */}
      <div className="min-h-0" inert={!open}>
        {open && (
          <div className="content-container flex flex-col gap-1 py-3">
            {nav.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Fragment key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={pathname === item.href ? "page" : active ? "true" : undefined}
                    className={cn(
                      "rounded-md px-2 py-2.5 text-sm font-semibold",
                      active ? "bg-surface-muted text-brand" : "text-foreground/85 hover:bg-surface-muted"
                    )}
                  >
                    {item.label}
                  </Link>
                  {item.children?.map((child) => (
                    <Link
                      key={child.href}
                      href={child.href}
                      onClick={() => setOpen(false)}
                      aria-current={pathname === child.href ? "page" : undefined}
                      className={cn(
                        "ml-4 rounded-md px-2 py-2.5 text-sm",
                        pathname === child.href ? "text-brand" : "text-muted hover:bg-surface-muted"
                      )}
                    >
                      {child.label}
                    </Link>
                  ))}
                </Fragment>
              );
            })}
            <Link
              href="/subscribe"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-full bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-foreground"
            >
              Subscribe
            </Link>
            <Weather className="mt-3 px-2 text-xs font-medium uppercase tracking-wide text-muted" />
          </div>
        )}
      </div>
    </nav>
  );
}

/**
 * One section in the desktop row, with its subcategories in a small menu on
 * hover or keyboard focus. The section name is always a plain link; a touch
 * goes straight to the section page, which lists the same subcategories.
 */
function SectionLink({ item, pathname }: { item: NavItem; pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
  const children = item.children ?? [];

  return (
    <li
      className="relative"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setOpen(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        linkRef.current?.focus();
        setOpen(false);
      }}
    >
      <Link
        ref={linkRef}
        href={item.href}
        onClick={() => setOpen(false)}
        aria-current={pathname === item.href ? "page" : active ? "true" : undefined}
        className={cn(
          "font-sans text-xs font-semibold uppercase tracking-[0.1em] decoration-1 underline-offset-4 hover:underline",
          active
            ? "text-brand underline decoration-2"
            : "text-foreground/85 hover:text-foreground"
        )}
      >
        {item.label}
      </Link>
      {open && children.length > 0 && (
        // Padding, not margin, so the pointer never crosses a gap.
        <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
          <ul
            aria-label={`${item.label} subcategories`}
            className="card-shadow min-w-44 border border-border bg-background py-1.5"
          >
            {children.map((child) => (
              <li key={child.href}>
                <Link
                  href={child.href}
                  onClick={() => setOpen(false)}
                  aria-current={pathname === child.href ? "page" : undefined}
                  className={cn(
                    "block whitespace-nowrap px-4 py-2 font-sans text-sm hover:bg-surface-muted",
                    pathname === child.href ? "text-brand" : "text-foreground/85"
                  )}
                >
                  {child.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/**
 * The site masthead, on every page: a centered nameplate between thin rules,
 * a dateline, and a plain row of sections — the furniture of a printed front
 * page.
 *
 * It scrolls away rather than sticking: a nameplate this size pinned to the
 * top would eat a third of a laptop screen.
 */
function MastheadHeader({
  nav,
  open,
  setOpen,
  pathname,
}: {
  nav: NavItem[];
  open: boolean;
  setOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  pathname: string | null;
}) {
  return (
    <header data-site-header className="border-b border-border bg-background">
      <div className="content-container">
        {/* Utility row. Each control is a 44x44 tap target (the row is 48px
            tall) around a smaller visual, so the row looks as it did on
            desktop while staying easy to hit on a phone. */}
        <div className="flex h-12 items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          <div className="-ml-1.5 flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search"
              aria-keyshortcuts="/"
              title="Search (press /)"
              className="group inline-flex h-11 w-11 shrink-0 items-center justify-center text-foreground"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-surface-muted">
                <Search className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
            <Weather className="hidden md:flex" />
          </div>
          <div className="-mr-1.5 flex items-center gap-1 md:mr-0">
            {/* Shown at every width: on phones it was only inside the menu. */}
            <Link
              href="/subscribe"
              className="group inline-flex h-11 min-w-11 shrink-0 items-center justify-center"
            >
              <span className="rounded-sm bg-foreground px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-background transition-opacity group-hover:opacity-85 sm:px-3.5">
                Subscribe
              </span>
            </Link>
            <button
              type="button"
              aria-label="Toggle menu"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-foreground md:hidden"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border">
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </span>
            </button>
          </div>
        </div>

        {/* Nameplate */}
        <div className="border-t border-foreground/80 pb-3 pt-4 text-center sm:pb-4 sm:pt-6">
          {/* Mark and name share one line at every width. The name scales
              with the viewport on phones so the pair never wraps, down to
              320px; the mark is sized in em to stay a touch under the
              name's height. */}
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-[0.22em] whitespace-nowrap font-serif text-[clamp(1.4rem,7.6vw,2.1rem)] font-bold leading-none tracking-tight text-foreground sm:text-6xl lg:text-7xl"
          >
            <NjMark className="h-[0.86em] w-auto shrink-0 text-brand" />
            <span>Northeastern Journal</span>
          </Link>
          <p className="mt-2 whitespace-nowrap font-serif text-[clamp(0.7rem,3.6vw,0.875rem)] italic text-muted sm:mt-3 sm:text-base">
            {siteConfig.tagline}
          </p>
        </div>

        {/* Dateline between double rules */}
        <div className="flex items-center justify-center gap-3 border-y-[3px] border-double border-foreground/80 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground/80">
          <TodayLabel />
        </div>

        {/* Sections */}
        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 py-2.5 lg:gap-x-8">
            {nav.map((item) => (
              <SectionLink key={item.href} item={item} pathname={pathname} />
            ))}
          </ul>
        </nav>
      </div>

      <MobileNav nav={nav} open={open} setOpen={setOpen} pathname={pathname} />
    </header>
  );
}
