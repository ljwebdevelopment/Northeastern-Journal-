import { test } from "node:test";
import assert from "node:assert/strict";
import { getsIssue, nextMonth } from "../src/lib/print/mailing-list.ts";

const base = {
  status: "active",
  first_issue: "2027-03-01",
  cancel_at_period_end: false,
  current_period_end: "2028-01-10T00:00:00Z",
};

test("an active subscriber gets every issue from their first one", () => {
  assert.equal(getsIssue(base, "2027-02"), false);
  assert.equal(getsIssue(base, "2027-03"), true);
  assert.equal(getsIssue(base, "2028-06"), true);
});

test("a failed renewal Stripe is retrying still gets the paper", () => {
  assert.equal(getsIssue({ ...base, status: "past_due" }, "2027-05"), true);
});

test("cancelled or unpaid subscriptions get nothing", () => {
  for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"]) {
    assert.equal(getsIssue({ ...base, status }, "2027-05"), false, status);
  }
});

test("cancelling keeps issues coming until the paid year ends", () => {
  const leaving = { ...base, cancel_at_period_end: true, current_period_end: "2027-12-20T00:00:00Z" };
  assert.equal(getsIssue(leaving, "2027-12"), true);
  assert.equal(getsIssue(leaving, "2028-01"), false);
});

test("nextMonth", () => {
  assert.equal(nextMonth("2027-03"), "2027-04");
  assert.equal(nextMonth("2027-12"), "2028-01");
});
