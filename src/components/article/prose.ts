/**
 * The typographic treatment for article body HTML.
 *
 * Shared so the draft preview is a true preview: if this list and the live
 * article page ever drift, previewing stops telling you anything about how the
 * piece will actually read.
 */
const PROSE = `prose prose-neutral dark:prose-invert
  prose-headings:font-serif prose-headings:tracking-tight
  prose-h2:mt-12 prose-h2:text-2xl prose-h3:text-xl
  prose-p:text-[1.0625rem] prose-p:leading-[1.75]
  prose-a:text-accent prose-a:underline-offset-2
  prose-blockquote:border-l-brand prose-blockquote:font-serif
  prose-blockquote:not-italic prose-blockquote:text-foreground
  prose-img:rounded-xl
  prose-figcaption:text-sm prose-figcaption:text-muted`;

export const ARTICLE_PROSE_CLASS = `drop-cap ${PROSE} mx-auto max-w-[38rem]`;

/** One answer in the Two answers layout: fills its column, no drop cap. */
export const ANSWER_PROSE_CLASS = `${PROSE} max-w-none`;
