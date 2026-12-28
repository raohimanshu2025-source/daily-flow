// Floating mic: only our own link counts, each request opens the sheet once, old ones are dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpeakUrl, requestSpeak, takeSpeakRequest } from "../src/lib/speak.ts";

test("only the speak link opens the mic", () => {
  assert.ok(isSpeakUrl("in.rozanapay.app://speak"));
  assert.ok(isSpeakUrl("in.rozanapay.app://speak/"));
  for (const u of ["in.rozanapay.app://login-callback#access_token=x", "in.rozanapay.app://speaker", "https://rozanapay.app/speak", ""]) assert.ok(!isSpeakUrl(u), u);
});

test("a request opens the sheet once", () => {
  requestSpeak(1000);
  assert.equal(takeSpeakRequest(1500), true);
  assert.equal(takeSpeakRequest(1600), false);
});

test("an old request is dropped", () => {
  requestSpeak(1000);
  assert.equal(takeSpeakRequest(1000 + 3 * 60 * 1000), false);
});
