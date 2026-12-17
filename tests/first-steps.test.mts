import { test } from "node:test";
import assert from "node:assert/strict";
import { firstSteps } from "../src/lib/first-steps.ts";

test("new user: nothing done, next is income", () => {
  const r = firstSteps({ incomes: 0, expenses: 0, goals: 0 });
  assert.equal(r.doneCount, 0);
  assert.equal(r.allDone, false);
  assert.equal(r.next?.id, "income");
});

test("steps tick off from real data, in any order", () => {
  const r = firstSteps({ incomes: 0, expenses: 2, goals: 1 });
  assert.equal(r.doneCount, 2);
  assert.equal(r.next?.id, "income");
});

test("all three done", () => {
  const r = firstSteps({ incomes: 5, expenses: 1, goals: 1 });
  assert.equal(r.allDone, true);
  assert.equal(r.next, null);
});
