// Sign-in errors must reach people in their own language, never as raw English server text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authErrorKey, isEmailNotConfirmed } from "../src/lib/auth-error.ts";

const cases: [object, string][] = [
  [{ code: "invalid_credentials", message: "Invalid login credentials" }, "auth.err.wrong"],
  [{ message: "Invalid login credentials" }, "auth.err.wrong"],
  [{ code: "email_not_confirmed", message: "Email not confirmed" }, "auth.err.notConfirmed"],
  [{ code: "user_already_exists", message: "User already registered" }, "login.exists"],
  [{ code: "weak_password", message: "Password should contain..." }, "auth.err.weak"],
  [{ code: "same_password", message: "New password should be different from the old password." }, "auth.err.samePassword"],
  [{ code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" }, "auth.err.tooMany"],
  [{ code: "captcha_failed", message: "captcha protection: request disallowed" }, "auth.err.captcha"],
  [{ code: "validation_failed", message: "Unable to validate email address: invalid format" }, "auth.err.email"],
  [new TypeError("Failed to fetch"), "auth.err.net"],
  [{ name: "AuthRetryableFetchError", message: "{}" }, "auth.err.net"],
  [{ message: "Something new" }, "auth.err.other"],
];

test("every known sign-in error maps to its own message", () => {
  for (const [err, key] of cases) assert.equal(authErrorKey(err), key, JSON.stringify(err));
});

test("every message exists in the word list", () => {
  const words = readFileSync("src/lib/i18n.ts", "utf8");
  for (const [, key] of cases) assert.ok(words.includes(`'${key}':`), key);
});

test("unverified email is recognised", () => {
  assert.ok(isEmailNotConfirmed({ message: "Email not confirmed" }));
  assert.ok(!isEmailNotConfirmed({ code: "invalid_credentials" }));
});
