import { test } from "node:test";
import assert from "node:assert/strict";
import { entryDate, localDayKey } from "../src/lib/dates.ts";

test("today/yesterday switch dates the entry on the right IST day", () => {
  for (const iso of ["2026-12-19T18:00:00Z", "2026-12-19T19:00:00Z", "2026-12-20T00:10:00Z", "2027-03-01T05:00:00Z"]) {
    const now = new Date(iso);
    assert.equal(localDayKey(entryDate("today", now)), localDayKey(now));
    const y = new Date(now); y.setDate(y.getDate() - 1);
    assert.equal(localDayKey(entryDate("yesterday", now)), localDayKey(y), iso);
  }
  assert.equal(localDayKey(entryDate("yesterday", new Date("2027-03-01T05:00:00Z"))), "2027-02-28");
});
