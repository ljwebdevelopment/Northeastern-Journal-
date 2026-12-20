export const siteConfig = {
  name: "Northeastern Journal",
  /** Other names readers search for; emitted as `alternateName` in JSON-LD. */
  alternateNames: ["The Northeastern Journal", "Northeastern Journal Oklahoma", "The Journal"],
  tagline: "Independent News for Northeastern Oklahoma",
  shortTagline: "Independent Local Journalism",
  description:
    "Northeastern Journal is an independent newsroom covering northeastern Oklahoma — local reporting, civic accountability, culture, and community voices.",
  url: "https://www.northeasternjournal.com",
  /** Newsroom inbox for tips and corrections; shown in the footer and on About. */
  contactEmail: "editor@northeasternjournal.com",
  /**
   * Postal address shown in every newsletter footer (required by US
   * anti-spam law) and on the Privacy page. To change it, edit this one line.
   * A NEWSLETTER_MAILING_ADDRESS setting in Vercel, if present, overrides it
   * in emails.
   */
  mailingAddress: "Northeastern Journal, 514 S. Muskogee Ave., Tahlequah, OK 74464",
  ogImage: "https://www.northeasternjournal.com/opengraph-image",
  /**
   * The people who founded and operate the Journal. Rendered on the About
   * page and in the Organization JSON-LD. Contributors are stored in
   * Supabase (`authors`) and are intentionally *not* listed here — the
   * masthead grows without a code change.
   */
  founders: [
    { name: "Cheryl Leeds", role: "Co-Founder & Editor" },
    { name: "Luke H. Johnson", role: "Co-Founder & Publisher" },
  ],
  /**
   * Official accounts. Every value is rendered in the footer and emitted as
   * `sameAs` in the Organization JSON-LD, so only add a platform here once
   * the account actually exists.
   */
  links: {
    substack: "https://open.substack.com/pub/northeasternjournal",
    bluesky: "https://bsky.app/profile/northeasternj.bsky.social",
    facebook: "https://www.facebook.com/share/19GKdQA5Q5/?mibextid=wwXIfr",
    instagram: "https://www.instagram.com/northeasternjournaloffical",
    x: "https://x.com/northeastjou",
  },
  /**
   * When reader-facing counts appear. Small numbers make a young site look
   * empty, so counts stay hidden until they say something. Views are still
   * recorded and always shown to editors in the admin area.
   */
  engagement: {
    /** Show read/view counts to readers (article pages, author pages, newsletter). */
    showViewCounts: false,
    /** Fewest likes before the number appears beside the heart. */
    minLikesToShow: 5,
    /** Fewest comments before the count appears; below it, "Comment". */
    minCommentsToShow: 1,
  },
  /** Rules for the section blocks below the fold on the homepage. */
  homepage: {
    /** Stories older than this many days drop out of the section blocks. */
    sectionMaxAgeDays: 30,
    /**
     * Sections whose homepage block shows News-type stories only; their
     * opinion pieces run in the Opinion column instead. Press releases are
     * left out too; add "press" to `newsOnlyTypes` to let them in.
     */
    newsOnlySections: ["local-news", "politics", "education"],
    newsOnlyTypes: ["news"],
    /** Most Read ranks by reads over this many days… */
    mostReadDays: 7,
    /** …or over this many, when the shorter window yields fewer than 5 stories. */
    mostReadFallbackDays: 14,
    /** "This Week" strip: items dated today through this many days, Central time… */
    thisWeekDays: 7,
    /** …at most this many. The strip hides itself when none qualify. */
    thisWeekMax: 5,
  },
  /**
   * Print subscriptions, shown on /subscribe.
   *
   * While `enabled` is false the plans are on display only: their buttons
   * read "Coming soon", do nothing and collect nothing. Setting it to true
   * is the one switch that turns the buttons on, once Stripe Checkout is
   * wired up (see the TODO in components/subscribe/print-plan-button.tsx).
   */
  printSubscriptions: {
    enabled: false,
    plans: [
      {
        id: "online_print",
        name: "Online + Print",
        // TODO: set the yearly price in US dollars, e.g. 120. Until then
        // the card shows "Price coming soon".
        priceYearly: null as number | null,
        /** Small label above the plan name; marks the highlighted card. */
        badge: "Most complete" as string | null,
        features: ["Everything in Online", "Monthly print edition mailed to you"],
        cta: "Get both",
      },
      {
        id: "print_only",
        name: "Print only",
        // TODO: set the yearly price in US dollars.
        priceYearly: null as number | null,
        badge: null as string | null,
        features: ["Monthly print edition mailed to you", "No emails"],
        cta: "Get print",
      },
    ],
  },
  /**
   * Fallback navigation, used only before anything is published. Every entry
   * must be a page that exists unconditionally — section pages 404 while
   * empty, so they can't appear here. The real nav is assembled at request
   * time from published sections; see `lib/navigation.ts`.
   */
  nav: [
    { label: "About", href: "/about" },
    { label: "Contributors", href: "/authors" },
    { label: "Newsletter", href: "/newsletter" },
    { label: "Contribute", href: "/contribute" },
  ],
  /**
   * Evergreen footer links only — every page here exists regardless of what
   * has been published. About and Write for Us live in the footer's Contact
   * block, and Search and Privacy in its bottom bar, so none repeat here. Sections and collections are appended at request
   * time by `buildFooterColumns`, which knows which ones have content.
   */
  footerColumns: [
    {
      title: "The Journal",
      links: [
        { label: "Contributors", href: "/authors" },
        { label: "Cherokee Nana", href: "/cherokee-nana" },
        { label: "Newsletter", href: "/newsletter" },
        { label: "Subscribe", href: "/subscribe" },
      ],
    },
  ],
};

export type SiteConfig = typeof siteConfig;
