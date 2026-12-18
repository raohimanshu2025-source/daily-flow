import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreStatus, incomeDayCount } from "../src/lib/score-ready.ts";

test("score waits for 3 different days of income", () => {
  assert.deepEqual(scoreStatus([]), { ready: false, days: 0, need: 3 });
  const twoSameDay = [{ date: "2026-12-18T05:00:00Z" }, { date: "2026-12-18T09:00:00Z" }];
  assert.equal(incomeDayCount(twoSameDay), 1);
  assert.equal(scoreStatus(twoSameDay).ready, false);
  const three = [...twoSameDay, { date: "2026-12-16T06:00:00Z" }, { date: "2026-12-17T06:00:00Z" }];
  assert.deepEqual(scoreStatus(three), { ready: true, days: 3, need: 3 });
});

test("days are counted in IST, not UTC", () => {
  // 18 Dec 23:00 IST and 19 Dec 01:00 IST are two different days in India (tests run with TZ=Asia/Kolkata, like users' phones)
  const late = [{ date: "2026-12-18T17:30:00Z" }, { date: "2026-12-18T19:30:00Z" }];
  assert.equal(incomeDayCount(late), 2);
});
