import { siteConfig } from "@/lib/site-config";

/**
 * Whether a reader-facing count is worth showing. Thresholds live in
 * `siteConfig.engagement`; change them there. The admin area ignores these
 * and always shows the real numbers.
 */

const { showViewCounts, minLikesToShow, minCommentsToShow } = siteConfig.engagement;

export const showViewCount = (views: number | null | undefined) =>
  showViewCounts && (views ?? 0) > 0;

export const showLikeCount = (likes: number | null | undefined) =>
  (likes ?? 0) >= Math.max(1, minLikesToShow);

export const showCommentCount = (comments: number | null | undefined) =>
  (comments ?? 0) >= Math.max(1, minCommentsToShow);
