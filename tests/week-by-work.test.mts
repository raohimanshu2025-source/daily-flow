import { test } from "node:test";
import assert from "node:assert/strict";
import { weekByWork } from "../src/lib/week-by-work.ts";

const week = ["2026-12-11","2026-12-12","2026-12-13","2026-12-14","2026-12-15","2026-12-16","2026-12-17"];

test("splits the week by kind of work, biggest first", () => {
  const r = weekByWork([
    { amount: 500, date: "2026-12-17", source: "Delivery" },
    { amount: 300, date: "2026-12-16", source: "Delivery" },
    { amount: 200, date: "2026-12-16", source: "Painting" },
  ], week);
  assert.equal(r.total, 1000);
  assert.deepEqual(r.rows.map(x => [x.source, x.amount, x.days, x.pct]), [["Delivery", 800, 2, 80], ["Painting", 200, 1, 20]]);
});

test("ignores entries outside the week and empty weeks give zero", () => {
  const r = weekByWork([{ amount: 900, date: "2026-12-10", source: "Delivery" }], week);
  assert.equal(r.total, 0);
  assert.equal(r.rows.length, 0);
});

test("same day twice counts as one day", () => {
  const r = weekByWork([
    { amount: 100, date: "2026-12-17", source: "Delivery" },
    { amount: 100, date: "2026-12-17T10:00:00", source: "Delivery" },
  ], week);
  assert.equal(r.rows[0].days, 1);
});

import { weekBy } from "../src/lib/week-by-work.ts";
import { normalizePlatform } from "../src/lib/platforms.ts";

test("split by app puts untagged entries under No app", () => {
  const r = weekBy([
    { amount: 400, date: "2026-12-17", source: "Delivery", platform: "Swiggy" },
    { amount: 200, date: "2026-12-16", source: "Delivery", platform: "Swiggy" },
    { amount: 300, date: "2026-12-16", source: "Delivery", platform: "Zomato" },
    { amount: 100, date: "2026-12-15", source: "Construction" },
  ], week, "platform");
  assert.deepEqual(r.rows.map(x => [x.source, x.amount, x.days]), [["Swiggy", 600, 2], ["Zomato", 300, 1], ["", 100, 1]]);
  assert.equal(r.total, 1000);
});

test("app names are cleaned", () => {
  assert.equal(normalizePlatform(" swiggy "), "Swiggy");
  assert.equal(normalizePlatform("Swiggy weekly payout"), "Swiggy");
  assert.equal(normalizePlatform("ज़ोमैटो"), "Zomato");
  assert.equal(normalizePlatform("Flipkart"), "Amazon / Flipkart");
  assert.equal(normalizePlatform("Work"), null);
  assert.equal(normalizePlatform(""), null);
  assert.equal(normalizePlatform("My own tea stall near the station gate"), "My own tea stall near the stat");
});

test("app matching uses whole words", () => {
  assert.equal(normalizePlatform("Coca cola shop"), "Coca cola shop");
  assert.equal(normalizePlatform("Ola ride money"), "Ola");
  assert.equal(normalizePlatform("uber eats payout"), "Uber");
});
