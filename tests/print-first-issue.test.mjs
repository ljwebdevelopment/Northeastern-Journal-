import { test } from "node:test";
import assert from "node:assert/strict";
import { firstIssueMonth, issueLabel, issueDate } from "../src/lib/print/first-issue.ts";

const rule = { cutoffDay: 15, launchIssue: "2027-03" };

test("everyone who joins before launch gets the March 2027 launch edition", () => {
  assert.equal(firstIssueMonth("2026-12-20", rule), "2027-03");
  assert.equal(firstIssueMonth("2027-01-10", rule), "2027-03");
  assert.equal(firstIssueMonth("2027-02-15", rule), "2027-03");
});

test("on or before the 15th: next month's issue", () => {
  assert.equal(firstIssueMonth("2027-03-01", rule), "2027-04");
  assert.equal(firstIssueMonth("2027-03-15", rule), "2027-04");
});

test("after the 15th: the issue after next", () => {
  assert.equal(firstIssueMonth("2027-02-16", rule), "2027-04");
  assert.equal(firstIssueMonth("2027-03-16", rule), "2027-05");
});

test("rolls over the year end", () => {
  assert.equal(firstIssueMonth("2027-11-20", rule), "2028-01");
  assert.equal(firstIssueMonth("2027-12-05", rule), "2028-01");
  assert.equal(firstIssueMonth("2027-12-31", rule), "2028-02");
});

test("labels", () => {
  assert.equal(issueLabel("2027-03"), "March 2027");
  assert.equal(issueDate("2027-03"), "2027-03-01");
});
