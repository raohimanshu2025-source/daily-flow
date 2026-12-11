import { test } from "node:test";
import assert from "node:assert/strict";
import { localDayKey, validAmount } from "../src/lib/dates.ts";

test("validAmount: whole rupees 1..1,00,000 only", () => {
  for (const ok of [1, 650, "500", 100000]) assert.equal(validAmount(ok), true, String(ok));
  for (const bad of [0, -5, 100001, 12.5, "abc", "", NaN]) assert.equal(validAmount(bad as any), false, String(bad));
});

test("localDayKey uses the phone's calendar day, not UTC", () => {
  const d = new Date(2026, 11, 12, 1, 30); // 12 Dec 2026, 1:30 am local time
  assert.equal(localDayKey(d), "2026-12-12");
  assert.equal(localDayKey(d.toISOString()), "2026-12-12");
});
