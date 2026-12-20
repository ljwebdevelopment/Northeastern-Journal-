import { SubscribePrompt } from "@/components/article/subscribe-prompt";

/**
 * Shared by every article page (news, columns, essays, contributor and
 * partner pieces all live under /article/[category]/[slug]). Adds the free
 * Sunday Letter prompt, which renders nothing on the server, so the story's
 * HTML, caching and ads are exactly as before.
 */
export default function ArticleLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <SubscribePrompt />
    </>
  );
}
