import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEmail, isSendableEmail } from "../src/lib/security/email-validation.ts";

test("accepts and normalises ordinary addresses", () => {
  const r = checkEmail("  Reader@Example.ORG.uk ");
  assert.equal(r.ok, true);
  assert.equal(r.email, "reader@example.org.uk");
});

test("rejects malformed, overlong and throwaway addresses", () => {
  for (const bad of ["", "no-at-sign", "a@b", "a@b.c", "a b@c.com", "x@[127.0.0.1]",
    `${"a".repeat(65)}@mail.com`, `a@${"b".repeat(250)}.com`, "x@mailinator.com"]) {
    assert.equal(checkEmail(bad).ok, false, bad);
  }
});

test("placeholder domains are never sent to", () => {
  assert.equal(isSendableEmail("someone@example.com"), false);
  assert.equal(isSendableEmail("someone@gmail.com"), true);
});
