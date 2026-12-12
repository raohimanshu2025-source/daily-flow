import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../src/lib/safe-next.ts";

test("allows paths on the same site", () => {
  assert.equal(safeNextPath("/income"), "/income");
  assert.equal(safeNextPath("/oauth/consent?authorization_id=abc"), "/oauth/consent?authorization_id=abc");
});

test("refuses anything that could leave the site", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "javascript:alert(1)",
    "evil.com", "/\tevil", " /income", "/%0d%0aSet-Cookie:x", null, undefined, ""]) {
    const r = safeNextPath(bad as any);
    assert.ok(r === null || r.startsWith("/") && !r.startsWith("//"), `should refuse ${JSON.stringify(bad)} -> ${r}`);
  }
  assert.equal(safeNextPath("/\\evil.com"), null);
  assert.equal(safeNextPath("//evil.com"), null);
});
