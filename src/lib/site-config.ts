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
  /** The note beside the donate button and on donation receipts. To change it, edit this one line. */
  donationTaxNote: "Donations to the Northeastern Journal are not tax-deductible.",
  /**
   * The print subscription, sold on /subscribe through Stripe Checkout.
   *
   * The button goes live by itself once the three Stripe settings are added
   * in Vercel (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRINT_PRICE_ID;
   * see docs/STRIPE_SETUP.md). Until then it reads "Coming soon".
   *
   * `priceYearly` is only what the page *shows*. What readers are actually
   * charged is the Price in Stripe, so change both together.
   */
  printSubscription: {
    name: "Print Subscription",
    priceYearly: 100,
    issuesPerYear: 12,
    summary:
      "Our monthly 8-page print edition, mailed to your door. Twelve issues a year, postage included.",
    /** Shown first and highlighted on the print card. */
    includedBenefit: "Includes The Sunday Letter — our weekly Sunday newsletter, free.",
    features: [
      "An 8-page print edition every month",
      "12 issues a year, mailed to you",
      "Postage included (US addresses only)",
      "Renews yearly; cancel anytime",
    ],
    fundingLine: "Your subscription funds independent local reporting in northeastern Oklahoma.",
    /** Subscribe on or before this day of the month → next month's issue. */
    cutoffDay: 15,
    /** The first print edition. Earlier subscribers all start with it. */
    launchIssue: "2027-03",
    /** When an issue reaches mailboxes, completing "should arrive in …". */
    arrivalWindow: "the first week of",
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
