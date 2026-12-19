import { test } from "node:test";
import assert from "node:assert/strict";
import { periodTotal, thisWeekKeys } from "../src/lib/period-totals.ts";
import { inOut } from "../src/lib/ask.ts";
import { localDayKey } from "../src/lib/dates.ts";

// Saturday 19 Dec 2026; week starts Monday 14 Dec
const TODAY = "2026-12-19";
const rows = [
  { amount: 5000, date: "2026-12-15T06:00:00Z" },   // Tue, this week
  { amount: 500, date: "2026-12-12T15:00:00Z" },    // Sat before: last week
  { amount: 50, date: "2026-12-13T18:00:00Z" },     // Sun 13 Dec 23:30 IST: last week
  { amount: 100, date: "2026-12-13T19:00:00Z" },    // Mon 14 Dec 00:30 IST: this week
  { amount: 70, date: "2026-11-30T10:00:00Z" },     // last month
];

test("tiles use calendar week (Mon–today) and month (1st–today) in IST", () => {
  assert.equal(periodTotal(rows, "this_week", TODAY), 5100);
  assert.equal(periodTotal(rows, "this_month", TODAY), 5650);
  assert.equal(periodTotal(rows, "today", TODAY), 0);
});

test("tiles agree with Ask and the Analytics card", () => {
  const data = { incomes: rows.map(r => ({ ...r, source: "work" })), expenses: [], savings: [] };
  for (const k of ["today", "this_week", "this_month"] as const) {
    assert.equal(periodTotal(rows, k, TODAY), inOut(data, k, TODAY, (iso) => localDayKey(iso)).moneyIn, k);
  }
});

test("weekly card covers Monday to today", () => {
  assert.deepEqual(thisWeekKeys(TODAY), ["2026-12-19", "2026-12-18", "2026-12-17", "2026-12-16", "2026-12-15", "2026-12-14"]);
  assert.deepEqual(thisWeekKeys("2026-12-14"), ["2026-12-14"]);
});
