import { test } from "node:test";
import assert from "node:assert/strict";
import { pilotStats } from "../src/lib/pilot-stats.ts";

const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(5 + i).padStart(2, "0")}`); // 05..18
const e = (user_id: string, name: string, day: string) => ({ user_id, name, day });

test("counts active users, income loggers and habit users in the last 7 days", () => {
  const events = [
    e("a", "income_logged", "2026-12-18"), e("a", "income_logged", "2026-12-17"), e("a", "income_logged", "2026-12-15"),
    e("b", "income_logged", "2026-12-18"), e("b", "income_logged", "2026-12-18"),
    e("c", "app_open", "2026-12-16"),
    e("d", "income_logged", "2026-12-06"), // outside last 7
  ];
  const r = pilotStats(events, [], days);
  assert.equal(r.activeLast7, 3);
  assert.equal(r.loggersLast7, 2);
  assert.equal(r.habitUsersLast7, 1); // only "a" logged on 3 different days
  assert.equal(r.daily.at(-1)!.incomeEntries, 3);
  assert.equal(r.daily.at(-1)!.active, 2);
});

test("feature list skips app_open and errors, sorted by users", () => {
  const events = [
    e("a", "invite_tap", "2026-12-18"), e("b", "invite_tap", "2026-12-18"),
    e("a", "lesson_done", "2026-12-17"), e("a", "lesson_done", "2026-12-17"),
    e("a", "app_open", "2026-12-18"), e("a", "client_error", "2026-12-18"),
  ];
  const r = pilotStats(events, [], days);
  assert.deepEqual(r.features.map((f) => [f.name, f.users, f.count]), [["invite_tap", 2, 2], ["lesson_done", 1, 2]]);
});

test("sign-ups and team accounts left out", () => {
  const signups = [{ user_id: "a", day: "2026-12-18" }, { user_id: "x", day: "2026-12-01" }, { user_id: "admin", day: "2026-12-17" }];
  const events = [e("admin", "income_logged", "2026-12-18")];
  const r = pilotStats(events, signups, days, new Set(["admin"]));
  assert.equal(r.signups, 2);
  assert.equal(r.signupsLast7, 1);
  assert.equal(r.loggersLast7, 0);
  assert.equal(r.daily.at(-1)!.signups, 1);
});
