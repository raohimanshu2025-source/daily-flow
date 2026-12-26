// When records cannot be loaded the app must say so, never look empty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadProblem, isChunkError } from "../src/lib/load-problem.ts";
import { loadScreen } from "../src/lib/load-screen.ts";

const q = (key: string, status: string, data?: unknown, error?: unknown) => ({ queryKey: [key, "u"], state: { status, data, error } });
const net = new TypeError("Failed to fetch");

test("no problem while loading, when loaded, or when older records can still be shown", () => {
  assert.equal(loadProblem([q("income", "pending")]), null);
  assert.equal(loadProblem([q("income", "success", [])]), null);
  assert.equal(loadProblem([q("income", "error", [{ id: 1 }], net)]), null);
});

test("tells no internet apart from a server problem", () => {
  assert.equal(loadProblem([q("income", "error", undefined, net)]), "net");
  assert.equal(loadProblem([q("transactions", "error", undefined, { message: "permission denied" })]), "server");
});

test("side information (coins, score history) never raises the alarm", () => {
  assert.equal(loadProblem([q("coins", "error", undefined, net), q("credit_score_latest", "error", undefined, net)]), null);
});

test("recognises a missing screen file in Chrome, Safari and Firefox wording", () => {
  for (const m of ["Failed to fetch dynamically imported module: https://x/a.js", "Importing a module script failed.", "error loading dynamically imported module", "Unable to preload CSS for /a.css"]) assert.ok(isChunkError(new Error(m)), m);
  assert.equal(isChunkError(new Error("Cannot read properties of undefined")), false);
});

test("a missing screen reloads once, and never in a loop or without internet", async () => {
  const g = globalThis as any;
  const store = new Map<string, string>();
  let reloads = 0;
  g.sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
  g.window = { location: { reload: () => { reloads++; } } };
  const setOnline = (v: boolean) => Object.defineProperty(globalThis, "navigator", { value: { onLine: v }, configurable: true });
  const missing = () => Promise.reject(new Error("Failed to fetch dynamically imported module: /a.js"));

  setOnline(false);
  await assert.rejects(loadScreen(missing));
  assert.equal(reloads, 0);

  setOnline(true);
  void loadScreen(missing); // stays waiting while the page reloads
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(reloads, 1);
  await assert.rejects(loadScreen(missing)); // second time within a minute: show the error screen
  assert.equal(reloads, 1);

  await assert.rejects(loadScreen(() => Promise.reject(new Error("other"))));
  assert.equal(await loadScreen(async () => 7), 7);
});
