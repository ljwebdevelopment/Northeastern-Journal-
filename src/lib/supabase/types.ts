/**
 * Hand-maintained mirror of the Postgres schema in
 * `supabase/migrations/0001_initial_schema.sql`.
 *
 * If you change the SQL, change this file too — or regenerate it with:
 *   npx supabase gen types typescript --project-id <ref> > src/lib/supabase/types.ts
 */

import type { ArticleLayout, TwoAnswersRow } from "@/lib/content/two-answers";

export type UserRole = "admin" | "editor" | "contributor" | "reader";
export type ArticleStatus =
  | "draft"
  | "in_review"
  | "scheduled"
  | "published"
  | "archived";
export type SubscriberStatus = "pending" | "confirmed" | "unsubscribed" | "bounced";
export type Region = "local" | "national" | "world";
export type NewsletterStatus = "draft" | "sent";

/** How often a subscriber wants email. */
export type EmailFrequency = "immediate" | "daily" | "weekly";

export type EditorialNoteKind =
  | "comment"
  | "submitted"
  | "changes_requested"
  | "approved";
export type RevisionKind = "autosave" | "manual" | "publish";
export type LetterStatus = "pending" | "approved" | "rejected";

export type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  author_id: string | null;
  created_at: string;
  updated_at: string;
}

export type AllowlistRow = {
  email: string;
  role: UserRole;
  invited_by: string | null;
  invited_at: string;
  accepted_at: string | null;
}

export type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  created_at: string;
  /** Section sponsor, off by default. Absent before migration 0035. */
  sponsor_enabled?: boolean;
  sponsor_name?: string | null;
  sponsor_url?: string | null;
}

/** Optional second level under a category (migration 0033). */
export type SubcategoryRow = {
  id: string;
  category_id: string;
  slug: string;
  name: string;
  sort_order: number;
  created_at: string;
}

/** Migration 0034. An ordered set of articles. */
export type SeriesRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover_image_url: string | null;
  cover_image_alt: string;
  planned_parts: number | null;
  status: "ongoing" | "complete";
  /** Set when archived: off /series and out of the editor's dropdown. */
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type AuthorRow = {
  id: string;
  slug: string;
  name: string;
  role: string;
  photo_url: string | null;
  bio: string;
  long_bio: string;
  email: string | null;
  social: Record<string, string>;
  related_topics: string[];
  is_active: boolean;
  username: string | null;
  location: string | null;
  website: string | null;
  featured_quote: string | null;
  founding_role: string | null;
  quotes: AuthorQuoteRow[];
  reading_list: ReadingListRow[];
  timeline: TimelineRow[];
  professional_links: ProfessionalLinkRow[];
  video_playlist: string | null;
  speaking: string | null;
  podcast_url: string | null;
  show_subscriber_count: boolean;
  created_at: string;
  updated_at: string;
}

/** Shapes stored in the `authors` JSONB columns (migration 0007). */
export type AuthorQuoteRow = { id: string; text: string; source?: string };
export type ReadingListRow = { id: string; title: string; note?: string; url?: string };
export type TimelineRow = { id: string; year: string; label: string };
export type ProfessionalLinkRow = {
  id: string;
  kind: "syndicated" | "publication" | "award" | "press" | "portfolio";
  title: string;
  outlet?: string;
  url?: string;
  year?: string;
  description?: string;
};

export type SubscriberAuthorRow = {
  subscriber_id: string;
  author_id: string;
  created_at: string;
}

export type TagRow = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
}

export type ArticleRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string;
  body_html: string;
  body_markdown: string | null;

  status: ArticleStatus;
  published_at: string | null;
  scheduled_for: string | null;

  category_id: string | null;
  /** Always one of the category's own; enforced by the database (migration 0033). */
  subcategory_id?: string | null;
  author_id: string | null;
  created_by: string | null;
  updated_by: string | null;

  featured_image_url: string | null;
  featured_image_alt: string;
  featured_image_caption: string | null;

  seo_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;

  reading_minutes: number;
  word_count: number;
  region: Region | null;

  /**
   * Retired: the homepage lead is now simply the newest published article.
   * The columns stay in the database (old values kept, nothing reads them).
   */
  is_featured: boolean;
  is_breaking: boolean;
  is_trending: boolean;

  notify_subscribers: boolean;
  /** Announcement audience (migration 0020). Absent before it runs. */
  notify_audience?: NotifyAudience;
  notified_at: string | null;

  /** Unguessable id behind /preview/<token> (migration 0012). */
  preview_token: string;

  view_count: number;
  like_count: number;
  /**
   * The "Updated" time an editor chose to show readers (migration 0021).
   * Separate from `updated_at`, which moves on every save and every read.
   * Absent before the migration runs; null when no update is shown.
   */
  display_updated_at?: string | null;
  /** Correction shown at the end of the story, and when it was last changed (migration 0027). */
  correction_note?: string | null;
  correction_at?: string | null;
  /** Migration 0022. Null = derive from section and byline. */
  content_type?: "news" | "opinion" | "press" | null;
  content_source?: string | null;
  /** Guest writer, in place of the author (migration 0032). Null for staff work. */
  guest_name?: string | null;
  guest_url?: string | null;
  guest_credit?: string | null;
  /** Migration 0034. Both set or both null; enforced by the database. */
  series_id?: string | null;
  series_part?: number | null;
  /** Migration 0034. */
  layout?: ArticleLayout;
  two_answers?: TwoAnswersRow | null;
  created_at: string;
  updated_at: string;
}

/**
 * Migration 0009. The public site never selects this table directly — reads go
 * through `get_article_comments`, which omits `delete_token` and the request
 * metadata. This shape is the full row, as staff moderation sees it.
 */
export type ArticleCommentRow = {
  id: string;
  article_id: string;
  parent_id: string | null;
  author_name: string;
  body: string;
  delete_token: string;
  deleted_at: string | null;
  hidden_at: string | null;
  created_at: string;
  author_ip: string | null;
  author_user_agent: string | null;
}

/** What `get_article_comments` returns — the safe, public projection. */
export type PublicCommentRow = {
  id: string;
  parent_id: string | null;
  author_name: string;
  body: string;
  is_deleted: boolean;
  created_at: string;
}

/** An article row joined with its category, author, and tags. */
export type ArticleWithRelations = ArticleRow & {
  category: Pick<CategoryRow, "slug" | "name"> | null;
  /** Absent before migration 0033. */
  subcategory?: Pick<SubcategoryRow, "slug" | "name"> | null;
  author: Pick<AuthorRow, "slug" | "name" | "role" | "photo_url" | "bio"> | null;
  article_tags: { tag: Pick<TagRow, "slug" | "name"> | null }[] | null;
}

export type MediaRow = {
  id: string;
  storage_path: string;
  public_url: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  alt_text: string;
  caption: string | null;
  credit: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export type SubscriberRow = {
  id: string;
  email: string;
  name: string | null;
  status: SubscriberStatus;
  confirm_token: string;
  unsubscribe_token: string;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  source: string;
  frequency: EmailFrequency;
  consent_ip: string | null;
  consent_user_agent: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Migration 0010. One item as it appears in a rendered issue.
 *
 * A flattened copy rather than an article reference: this is what gets frozen
 * into `newsletter_issues.snapshot` at send time so the archive keeps showing
 * what subscribers received, even if the article changes later.
 */
export type NewsletterItem = {
  slug: string;
  title: string;
  excerpt: string;
  url: string;
  imageUrl: string | null;
  imageAlt: string;
  categoryName: string | null;
  authorName: string | null;
  publishedAt: string;
  readingMinutes: number | null;
  viewCount: number | null;
};

export type NewsletterSnapshot = {
  lead: NewsletterItem | null;
  latest: NewsletterItem[];
  trending: NewsletterItem[];
};

export type NewsletterIssueRow = {
  id: string;
  /** Null while a draft: the number is assigned when the issue is sent (0029). */
  issue_number: number | null;
  slug: string;
  title: string;
  summary: string;
  intro: string;
  status: NewsletterStatus;

  lead_article_id: string | null;
  latest_ids: string[];
  trending_ids: string[];

  snapshot: NewsletterSnapshot | null;

  sent_at: string | null;
  recipients: number;
  succeeded: number;
  failed: number;

  created_by: string | null;
  sent_by: string | null;
  created_at: string;
  updated_at: string;
}

export type EmailSendRow = {
  id: string;
  article_id: string | null;
  /** Set when the send was a newsletter issue (migration 0012). */
  newsletter_issue_id: string | null;
  subject: string;
  recipients: number;
  succeeded: number;
  failed: number;
  sent_by: string | null;
  error: string | null;
  created_at: string;
}

export type EditorialNoteRow = {
  id: string;
  article_id: string;
  author_id: string | null;
  kind: EditorialNoteKind;
  body: string;
  resolved_at: string | null;
  created_at: string;
}

export type ArticleRevisionRow = {
  id: string;
  article_id: string;
  created_by: string | null;
  kind: RevisionKind;
  title: string;
  subtitle: string | null;
  excerpt: string;
  body_html: string;
  body_markdown: string | null;
  word_count: number;
  /** Migration 0034. Null on versions saved before it. */
  layout?: ArticleLayout | null;
  two_answers?: TwoAnswersRow | null;
  created_at: string;
}

export type LetterRow = {
  id: string;
  name: string;
  email: string;
  location: string | null;
  subject: string;
  body: string;
  article_id: string | null;
  status: LetterStatus;
  moderated_by: string | null;
  moderated_at: string | null;
  editor_note: string | null;
  consent_ip: string | null;
  consent_user_agent: string | null;
  created_at: string;
}

/** The public projection of a letter — no address, no moderation trail. */
export type LetterPublicRow = Pick<
  LetterRow,
  "id" | "name" | "location" | "subject" | "body" | "article_id" | "created_at"
>;

export type SubscriberCategoryRow = {
  subscriber_id: string;
  category_id: string;
  created_at: string;
}

export type ArticleViewsDailyRow = {
  article_id: string;
  day: string;
  views: number;
}

// --- Collections (migration 0014) -------------------------------------------
// Books, videos, conversations, and newsletter issues. All four share the same
// simple lifecycle — `is_published` plus a date — rather than the article
// status enum, because none of them are drafted, reviewed, or announced.

export type CollectionBase = {
  id: string;
  slug: string;
  title: string;
  is_published: boolean;
  published_at: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BookRow = CollectionBase & {
  author_id: string | null;
  cover_url: string | null;
  synopsis: string;
  review_excerpt: string;
  buy_url: string | null;
  reading_guide_url: string | null;
  sort_order: number;
}

export type VideoRow = CollectionBase & {
  description: string;
  youtube_id: string;
  thumbnail_url: string | null;
  category_id: string | null;
  playlist: string | null;
  sort_order: number;
}

export type ConversationTurn = { speaker: string; text: string };

export type ConversationRow = CollectionBase & {
  format: "point-counterpoint" | "interview" | "roundtable" | "dialogue";
  participants: string[];
  excerpt: string;
  body: ConversationTurn[];
  image_url: string | null;
  sort_order: number;
}


export type SettingRow = {
  key: string;
  value: Record<string, unknown>;
  updated_by: string | null;
  updated_at: string;
}

/** One "This Week in Northeastern Oklahoma" item (migration 0025). */
export type WeekItemRow = {
  id: string;
  /** Calendar date, "2026-12-15". Shown through the end of that day, Central time. */
  item_date: string;
  /** "17:30:00", or null for an all-day item (migration 0026). */
  item_time: string | null;
  text: string;
  location: string | null;
  url: string | null;
  /** Off the homepage without being deleted (migration 0026). */
  is_hidden: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Migration 0031. A print-edition subscriber, synced from Stripe. */
export type PrintSubscriberRow = {
  id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  name: string;
  email: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
  canceled_at: string | null;
  first_issue: string;
  sunday_letter_opt_in: boolean;
  manage_token: string;
  confirmation_sent_at: string | null;
  created_at: string;
  updated_at: string;
};

/** An ad ordered on /advertise (migration 0035). */
export type AdOrderRow = {
  id: string;
  checkout_token: string;
  placement: "site" | "print" | "both";
  print_size: "business_card" | "eighth" | "quarter" | "half" | "full" | null;
  billing: "monthly" | "annual";
  amount_cents: number;
  business_name: string;
  contact_name: string;
  email: string;
  phone: string | null;
  website_url: string | null;
  site_image_path: string | null;
  print_image_path: string | null;
  payment_status: "unpaid" | "processing" | "paid";
  paid_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
  review_status: "pending_review" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Approved, paid-up site ads, without personal data (migration 0035). */
export type SiteAdPublicRow = { id: string; business_name: string; website_url: string };

/** One movement of money, in whole cents. Administrators only (migration 0036). */
export type FinanceEntryRow = {
  id: string;
  kind: "income" | "refund" | "chargeback" | "stripe_fee" | "expense" | "transfer" | "unknown";
  origin: "stripe" | "manual" | "ads_page" | "recurring";
  /** Calendar day in Central Time. */
  occurred_on: string;
  occurred_at: string | null;
  /** Positive in, negative out, before Stripe's fee. */
  amount_cents: number;
  fee_cents: number;
  net_cents: number;
  source: "print_subscription" | "site_ad" | "print_ad" | "bundle" | "sponsorship" | "donation_one_time" | "donation_monthly" | "other" | null;
  category_id: string | null;
  counterparty: string | null;
  description: string | null;
  payment_method: "check" | "cash" | "card" | "bank_transfer" | "other" | "stripe" | null;
  receipt_path: string | null;
  stripe_balance_transaction_id: string | null;
  stripe_object_id: string | null;
  stripe_charge_id: string | null;
  stripe_customer_id: string | null;
  customer_email: string | null;
  original_entry_id: string | null;
  /** Migration 0037. Set on a donation made through Stripe. */
  donation_id: string | null;
  recurring_id: string | null;
  recurring_for: string | null;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  search_text: string;
};

export type FinanceCategoryRow = { id: string; name: string; sort_order: number; created_at: string };

export type FinanceRecurringRow = {
  id: string;
  amount_cents: number;
  category_id: string;
  counterparty: string;
  description: string | null;
  payment_method: "check" | "cash" | "card" | "bank_transfer" | "other";
  repeats: "monthly" | "yearly";
  starts_on: string;
  ends_on: string | null;
  created_by: string | null;
  created_at: string;
};

export type FinanceHistoryRow = {
  id: number;
  entry_id: string;
  action: "added" | "edited" | "voided";
  changed_by: string | null;
  changed_at: string;
  before: Partial<FinanceEntryRow> | null;
  after: Partial<FinanceEntryRow>;
};

export type FinanceStripeEventRow = { event_id: string; type: string; processed_at: string };

/** A donation from /donate (migration 0037). Administrators only. */
export type DonationRow = {
  id: string;
  frequency: "one_time" | "monthly";
  amount_cents: number;
  name: string;
  email: string;
  message: string | null;
  newsletter_opt_in: boolean;
  consent_ip: string | null;
  consent_user_agent: string | null;
  status: "pending" | "confirmed";
  livemode: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean;
  manage_token: string;
  created_at: string;
  confirmed_at: string | null;
};

/** One payment on a donation: the first, or a renewal. Calendar days in Central Time. */
export type DonationPaymentRow = {
  stripe_payment_id: string;
  donation_id: string;
  status: "paid" | "failed";
  amount_cents: number;
  livemode: boolean;
  paid_on: string | null;
  failed_on: string | null;
  receipt_sent_at: string | null;
  created_at: string;
};

/** A line of donor_list(). */
export type DonorRow = {
  donor: string;
  email: string | null;
  name: string | null;
  total_cents: number;
  last_on: string | null;
  ever_monthly: boolean;
  monthly: "active" | "problem" | "ended" | null;
  messages: { on: string; text: string }[];
};

/** A line of finance_totals(): one month, kind, source and category. */
export type FinanceTotalRow = {
  month: string;
  kind: FinanceEntryRow["kind"];
  source: FinanceEntryRow["source"];
  category_id: string | null;
  amount: number;
  fee: number;
  entries: number;
};

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow>;
      subscriber_authors: Table<SubscriberAuthorRow>;
      admin_allowlist: Table<AllowlistRow>;
      categories: Table<CategoryRow>;
      subcategories: Table<SubcategoryRow>;
      series: Table<SeriesRow>;
      authors: Table<AuthorRow>;
      tags: Table<TagRow>;
      articles: Table<ArticleRow>;
      article_tags: Table<{ article_id: string; tag_id: string }>;
      /** Bylines after the lead author (migration 0018). */
      article_coauthors: Table<{ article_id: string; author_id: string; position: number }>;
      /** Contributors tagged on an article, "Featuring" (migration 0018). */
      article_mentions: Table<{ article_id: string; author_id: string; position: number }>;
      article_comments: Table<ArticleCommentRow>;
      media: Table<MediaRow>;
      settings: Table<SettingRow>;
      subscribers: Table<SubscriberRow>;
      print_subscribers: Table<PrintSubscriberRow>;
      ad_orders: Table<AdOrderRow>;
      donations: Table<DonationRow>;
      donation_payments: Table<DonationPaymentRow>;
      finance_entries: Table<FinanceEntryRow>;
      finance_categories: Table<FinanceCategoryRow>;
      finance_recurring: Table<FinanceRecurringRow>;
      finance_history: Table<FinanceHistoryRow>;
      finance_stripe_events: Table<FinanceStripeEventRow>;
      subscriber_categories: Table<SubscriberCategoryRow>;
      email_sends: Table<EmailSendRow>;
      newsletter_issues: Table<NewsletterIssueRow>;
      editorial_notes: Table<EditorialNoteRow>;
      article_revisions: Table<ArticleRevisionRow>;
      letters: Table<LetterRow>;
      article_views_daily: Table<ArticleViewsDailyRow>;
      books: Table<BookRow>;
      videos: Table<VideoRow>;
      conversations: Table<ConversationRow>;
      /** "This Week" strip on the homepage (migration 0025). */
      week_items: Table<WeekItemRow>;
    };
    // `{ [_ in never]: never }` — an empty object type. `Record<string, never>`
    // would make every key resolve to `never` when supabase-js intersects
    // Tables with Views, collapsing every query result to `never`.
    Views: {
      letters_public: Table<LetterPublicRow, never, never>;
      site_ads_public: Table<SiteAdPublicRow, never, never>;
    };
    Functions: {
      publish_due_articles: { Args: Record<string, never>; Returns: ArticleRow[] };
      auth_role: { Args: Record<string, never>; Returns: UserRole };
      /** Migration 0036. */
      post_recurring_expenses: { Args: Record<string, never>; Returns: number };
      donor_list: { Args: Record<string, never>; Returns: DonorRow[] };
      forget_unpaid_donations: { Args: Record<string, never>; Returns: number };
      finance_totals: { Args: { from_day: string | null; to_day: string | null }; Returns: FinanceTotalRow[] };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_staff: { Args: Record<string, never>; Returns: boolean };
      can_write: { Args: Record<string, never>; Returns: boolean };
      increment_article_view: { Args: { article_slug: string }; Returns: number | null };
      /** Migration 0024. Slugs only, ranked; no counts. */
      most_read_recent: {
        Args: { days?: number; max_items?: number };
        Returns: { slug: string }[];
      };
      set_article_like: {
        Args: { article_slug: string; liked: boolean };
        Returns: number | null;
      };
      get_article_comments: { Args: { article_slug: string }; Returns: PublicCommentRow[] };
      add_article_comment: {
        Args: {
          article_slug: string;
          comment_author: string;
          comment_body: string;
          reply_to?: string | null;
          ip?: string | null;
          user_agent?: string | null;
        };
        Returns: {
          id: string;
          parent_id: string | null;
          delete_token: string;
          created_at: string;
        }[];
      };
      delete_article_comment: {
        Args: { comment_id: string; token: string };
        Returns: boolean;
      };
      author_subscriber_count: { Args: { author_slug: string }; Returns: number };
      author_subscriber_counts: {
        Args: Record<string, never>;
        Returns: { author_slug: string; subscribers: number }[];
      };
      check_rate_limit: {
        Args: { limit_key: string; max_hits: number; window_seconds: number };
        Returns: boolean;
      };
      subscriber_preferences: {
        Args: { token: string };
        Returns: {
          email: string;
          name: string | null;
          status: SubscriberStatus;
          frequency: EmailFrequency;
          category_slugs: string[];
          author_slugs: string[];
        }[];
      };
      save_subscriber_preferences: {
        Args: {
          token: string;
          new_frequency?: EmailFrequency | null;
          category_slugs?: string[] | null;
          author_slugs?: string[] | null;
        };
        Returns: boolean;
      };
      daily_reads: {
        Args: { days?: number };
        Returns: { day: string; views: number }[];
      };
      top_articles: {
        Args: { days?: number; limit_count?: number };
        Returns: {
          article_id: string;
          title: string;
          slug: string;
          category_slug: string | null;
          views: number;
        }[];
      };
    };
    Enums: {
      user_role: UserRole;
      article_status: ArticleStatus;
      subscriber_status: SubscriberStatus;
      newsletter_status: NewsletterStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
}

/** Who an article announcement goes to: the byline's followers, or everyone. */
export type NotifyAudience = "author" | "all";
