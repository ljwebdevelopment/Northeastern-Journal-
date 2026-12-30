import Image from "next/image";
import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { isBlankHtml, type TwoAnswers } from "@/lib/content/two-answers";
import { cn } from "@/lib/utils";
import { ANSWER_PROSE_CLASS, ARTICLE_PROSE_CLASS } from "./prose";

export interface AnswerAuthor {
  /** Links the name to the profile when set. */
  slug?: string;
  name: string;
  role?: string;
  photo?: string | null;
}

/**
 * The body of a "Two answers" article: the shared intro, then the two answers
 * in equal columns on desktop and stacked on phones and tablets, where jump
 * buttons lead to each one.
 *
 * It is all one #article-body, in reading order, because the Listen recording,
 * reading progress and signup prompt find the story by that id. Anything in a
 * p, heading, li, blockquote or figcaption here is read aloud; the author's
 * role is a span so that only the name is.
 *
 * Shared with the draft preview, so a preview shows the real layout.
 */
export function TwoAnswersBody({
  value,
  authors,
  unoptimized = false,
}: {
  value: TwoAnswers;
  /** In the same order as the answers. */
  authors: (AnswerAuthor | undefined)[];
  unoptimized?: boolean;
}) {
  const answers = value.answers.map((answer, i) => ({
    ...answer,
    id: `answer-${i + 1}`,
    author: authors[i],
    name: authors[i]?.name ?? (i === 0 ? "First answer" : "Second answer"),
  }));

  return (
    <div className="mx-auto mt-10 max-w-6xl">
      <nav
        aria-label="Jump to an answer"
        className="mx-auto mb-8 grid max-w-[38rem] grid-cols-2 gap-3 lg:hidden"
      >
        {answers.map(({ id, name }) => (
          <a
            key={id}
            href={`#${id}`}
            className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold transition-colors hover:border-brand hover:text-brand"
          >
            <span className="min-w-0 flex-1 break-words leading-tight">
              <span className="sr-only">Jump to the answer by </span>
              {name}
            </span>
            <ArrowDown className="h-4 w-4 shrink-0" aria-hidden />
          </a>
        ))}
      </nav>

      <div id="article-body" data-zoomable>
        {!isBlankHtml(value.intro) && (
          <div
            // flow-root keeps the drop cap of a one-line intro out of the answers.
            className={cn(ARTICLE_PROSE_CLASS, "flow-root")}
            // Sanitized on write in `sanitizeArticleHtml`, see lib/article-html.ts.
            dangerouslySetInnerHTML={{ __html: value.intro }}
          />
        )}

        <div className="mt-10 grid gap-12 lg:grid-cols-2 lg:gap-0">
          {answers.map(({ id, name, author, html }, i) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-author`}
              // Focusable so keyboard and screen-reader users land here too.
              tabIndex={-1}
              className={cn(
                "mx-auto w-full min-w-0 max-w-[38rem] scroll-mt-24 border-border outline-none lg:max-w-none",
                i === 0 ? "lg:pr-10" : "border-t pt-10 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0"
              )}
            >
              <div className="flex items-center gap-4 border-b border-border pb-5">
                {author?.photo && (
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-surface-muted">
                    <Image src={author.photo} alt="" fill sizes="64px" className="object-cover" unoptimized={unoptimized} />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 id={`${id}-author`} className="break-words font-serif text-2xl font-bold leading-tight">
                    {author?.slug ? (
                      <Link href={`/author/${author.slug}`} className="hover:text-accent">
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </h2>
                  {author?.role && (
                    <span className="mt-1 block text-sm text-muted">{author.role}</span>
                  )}
                </div>
              </div>
              <div
                className={cn(ANSWER_PROSE_CLASS, "mt-6 [&>:first-child]:mt-0")}
                // Sanitized on write, as above.
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
