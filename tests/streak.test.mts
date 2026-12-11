import { test } from "node:test";
import assert from "node:assert/strict";
import { incomeStreak } from "../src/lib/streak.ts";

const now = new Date(2026, 11, 12, 20, 0); // 12 Dec 2026, 8 pm
const at = (day: number, h = 10) => new Date(2026, 11, day, h, 0);

test("counts consecutive days including today", () => {
  assert.deepEqual(incomeStreak([at(12), at(11), at(10), at(8)], now), { days: 3, loggedToday: true });
});

test("not logged today yet: streak up to yesterday stays alive", () => {
  assert.deepEqual(incomeStreak([at(11), at(10)], now), { days: 2, loggedToday: false });
});

test("a missed day breaks the streak", () => {
  assert.deepEqual(incomeStreak([at(10), at(9)], now), { days: 0, loggedToday: false });
});

test("several entries on one day count once; crosses month end", () => {
  const n = new Date(2027, 0, 1, 9);
  assert.equal(incomeStreak([new Date(2027, 0, 1, 8), new Date(2026, 11, 31, 9), new Date(2026, 11, 31, 18), new Date(2026, 11, 30)], n).days, 3);
});

test("no entries", () => {
  assert.deepEqual(incomeStreak([], now), { days: 0, loggedToday: false });
});
