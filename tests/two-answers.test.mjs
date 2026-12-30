import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isBlankHtml,
  joinTwoAnswers,
  parseTwoAnswers,
  twoAnswersProblem,
} from "../src/lib/content/two-answers.ts";
import { joinNames } from "../src/lib/content/byline-names.ts";

const stored = {
  intro: "<p>Intro</p>",
  answers: [{ author_id: "a", html: "<p>Yes</p>" }, { author_id: "b", html: "<p>No</p>" }],
};

test("standard articles never read as two answers", () => {
  assert.equal(parseTwoAnswers("standard", stored), undefined);
  assert.equal(parseTwoAnswers(undefined, undefined), undefined);
  assert.equal(parseTwoAnswers("two_answers", null), undefined);
});

test("a damaged value still gives two answers rather than throwing", () => {
  const value = parseTwoAnswers("two_answers", { answers: [{ html: 5 }] });
  assert.deepEqual(value, {
    intro: "",
    answers: [{ authorId: null, html: "" }, { authorId: null, html: "" }],
  });
});

test("the joined body keeps every word in order, and escapes names", () => {
  assert.equal(
    joinTwoAnswers("<p>Intro</p>", [
      { name: "A & <B>", html: "<p>Yes</p>" },
      { name: "", html: "<p>No</p>" },
    ]),
    "<p>Intro</p><h2>A &amp; &lt;B&gt;</h2><p>Yes</p><p>No</p>"
  );
  assert.equal(joinTwoAnswers("<p></p>", [{ name: "A", html: "<p> </p>" }]), "");
});

test("a picture on its own is not blank", () => {
  assert.equal(isBlankHtml("<p></p>"), true);
  assert.equal(isBlankHtml('<p><img src="x"></p>'), false);
});

test("publishing needs two different authors and two written answers", () => {
  const value = parseTwoAnswers("two_answers", stored);
  assert.equal(twoAnswersProblem(value), null);
  const change = (i, patch) => ({
    ...value,
    answers: value.answers.map((a, n) => (n === i ? { ...a, ...patch } : a)),
  });
  assert.match(twoAnswersProblem(change(1, { authorId: null })), /author for each/);
  assert.match(twoAnswersProblem(change(1, { authorId: "a" })), /different authors/);
  assert.match(twoAnswersProblem(change(0, { html: "<p></p>" })), /both answers/);
});

test("bylines read naturally in emails", () => {
  assert.equal(joinNames([]), null);
  assert.equal(joinNames(["A", null]), "A");
  assert.equal(joinNames(["A", "B"]), "A and B");
  assert.equal(joinNames(["A", "B", "C"]), "A, B and C");
});
