import { htmlToText } from "../richtext";

/**
 * The "Two answers" article layout: a shared intro, then two answers by two
 * different authors. Stored in `articles.two_answers` (migration 0034), in
 * display order. Pure, and shared by the editor, the save path and the page.
 */

export type ArticleLayout = "standard" | "two_answers";

export const isArticleLayout = (value: unknown): value is ArticleLayout =>
  value === "standard" || value === "two_answers";

/** As stored in the database. */
export type TwoAnswersRow = {
  intro: string;
  answers: { author_id: string | null; html: string }[];
};

export interface TwoAnswers {
  intro: string;
  answers: { authorId: string | null; html: string }[];
}

/** Reads the stored value, or undefined when it isn't a two-answer article. */
export function parseTwoAnswers(layout: unknown, value: unknown): TwoAnswers | undefined {
  if (layout !== "two_answers" || !value || typeof value !== "object") return undefined;
  const row = value as Partial<TwoAnswersRow>;
  const list = Array.isArray(row.answers) ? row.answers : [];
  return {
    intro: typeof row.intro === "string" ? row.intro : "",
    answers: [0, 1].map((i) => ({
      authorId: typeof list[i]?.author_id === "string" ? list[i].author_id : null,
      html: typeof list[i]?.html === "string" ? list[i].html : "",
    })),
  };
}

/** True when there is nothing to show: no words and no picture. */
export const isBlankHtml = (html: string) => !/<img\b/i.test(html) && !htmlToText(html).trim();

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Both answers as one ordinary body, each under its author's name. Saved as
 * `body_html` so search and word counts see every word, and used as the text
 * when an editor switches the article back to the Standard layout.
 */
export function joinTwoAnswers(
  intro: string,
  answers: readonly { name: string; html: string }[]
): string {
  return [
    isBlankHtml(intro) ? "" : intro,
    ...answers.map(({ name, html }) =>
      isBlankHtml(html) ? "" : `${name ? `<h2>${escapeHtml(name)}</h2>` : ""}${html}`
    ),
  ].join("");
}

/** Why this can't be published yet, or null when it can. */
export function twoAnswersProblem(value: TwoAnswers): string | null {
  const [first, second] = value.answers;
  if (!first?.authorId || !second?.authorId) return "Choose an author for each answer.";
  if (first.authorId === second.authorId) return "The two answers need different authors.";
  if (!htmlToText(first.html).trim() || !htmlToText(second.html).trim()) {
    return "Write both answers first.";
  }
  return null;
}
