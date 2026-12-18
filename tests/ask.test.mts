import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuestion, answer, periodFor, previousPeriod, type AskQuery } from "../src/lib/ask.ts";

const TODAY = "2026-12-18"; // a Friday; the week started Monday 14 Dec
const q = (text: string): AskQuery => {
  const r = parseQuestion(text, TODAY);
  assert.ok(r.ok, `should understand: ${text}`);
  return (r as any).query;
};

test("periods", () => {
  assert.deepEqual(periodFor("this_week", TODAY), { kind: "this_week", from: "2026-12-14", to: "2026-12-18" });
  assert.deepEqual(periodFor("last_week", TODAY), { kind: "last_week", from: "2026-12-07", to: "2026-12-13" });
  assert.deepEqual(periodFor("last_month", TODAY), { kind: "last_month", from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(periodFor("last_month", "2026-03-05"), { kind: "last_month", from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(periodFor("last_n_days", TODAY, 10), { kind: "last_n_days", n: 10, from: "2026-12-09", to: "2026-12-18" });
  assert.deepEqual(periodFor("this_week", "2026-12-14"), { kind: "this_week", from: "2026-12-14", to: "2026-12-14" });
  assert.deepEqual(previousPeriod(periodFor("last_n_days", TODAY, 7), TODAY), { kind: "date", n: 7, from: "2026-12-05", to: "2026-12-11" });
});

const cases: [string, Partial<AskQuery> & { from?: string; to?: string }][] = [
  ["Aaj maine kitna kamaya?", { metric: "income", from: TODAY, to: TODAY }],
  ["आज मैंने कितना कमाया?", { metric: "income", from: TODAY, to: TODAY }],
  ["How much did I earn today?", { metric: "income", from: TODAY, to: TODAY }],
  ["kal kitni kamai hui", { metric: "income", from: "2026-12-17", to: "2026-12-17" }],
  ["How much did I earn yesterday", { metric: "income", from: "2026-12-17" }],
  ["Is hafte ki kamai", { metric: "income", from: "2026-12-14", to: TODAY }],
  ["What is my total income this week?", { metric: "income", from: "2026-12-14" }],
  ["इस हफ़्ते की कमाई", { metric: "income", from: "2026-12-14" }],
  ["pichle hafte kitna kamaya", { metric: "income", from: "2026-12-07", to: "2026-12-13" }],
  ["Maine is week kitna kharch kiya?", { metric: "expense", from: "2026-12-14" }],
  ["How much did I spend this month?", { metric: "expense", from: "2026-12-01", to: TODAY }],
  ["Pichle mahine ka kharcha", { metric: "expense", from: "2026-11-01", to: "2026-11-30" }],
  ["पिछले महीने कितना खर्च हुआ", { metric: "expense", from: "2026-11-01" }],
  ["aaj kitna kharch kiya", { metric: "expense", from: TODAY }],
  ["Meri Zomato ki earning kitni hai?", { metric: "income", platform: "Zomato", from: "2026-12-01", periodSaid: false }],
  ["Swiggy se is hafte kitna mila", { metric: "income", platform: "Swiggy", from: "2026-12-14" }],
  ["How much did I earn from Uber this month", { metric: "income", platform: "Uber", from: "2026-12-01" }],
  ["उबर से कितना कमाया", { metric: "income", platform: "Uber" }],
  ["Delivery se is mahine kitna?", { metric: "income", source: "Delivery", from: "2026-12-01" }],
  ["Khane par kitna kharch hua?", { metric: "expense", category: "food" }],
  ["खाने पर इस हफ़्ते कितना खर्च", { metric: "expense", category: "food", from: "2026-12-14" }],
  ["Which category did I spend the most on?", { metric: "expense", top: "category" }],
  ["sabse zyada kharcha kis cheez par hua", { metric: "expense", top: "category" }],
  ["Kis app se sabse zyada kamaya is mahine", { metric: "income", top: "app", from: "2026-12-01" }],
  ["Maine kitna bachaya?", { metric: "savings" }],
  ["मेरी बचत कितनी है", { metric: "savings" }],
  ["Aaj ka hisaab", { metric: "summary", from: TODAY }],
  ["Give me my complete financial summary for today", { metric: "summary", from: TODAY }],
  ["इस हफ़्ते का हिसाब", { metric: "summary", from: "2026-12-14" }],
  ["pichle 10 din me kitna kamaya", { metric: "income", from: "2026-12-09", to: TODAY }],
  ["last 3 days spending", { metric: "expense", from: "2026-12-16" }],
  ["पिछले ७ दिन की कमाई", { metric: "income", from: "2026-12-12" }],
  ["15 December ko kitna kamaya", { metric: "income", from: "2026-12-15", to: "2026-12-15" }],
  ["15 दिसंबर को कितना खर्च", { metric: "expense", from: "2026-12-15" }],
  ["How much did I earn this year", { metric: "income", from: "2026-01-01" }],
  ["Zomato kitna", { metric: "income", platform: "Zomato" }],
];

for (const [text, want] of cases) {
  test(`understands: ${text}`, () => {
    const got = q(text);
    const { from, to, ...rest } = want;
    for (const [k, v] of Object.entries(rest)) assert.deepEqual((got as any)[k], v, `${k} for "${text}"`);
    if (from) assert.equal(got.period.from, from, `from for "${text}"`);
    if (to) assert.equal(got.period.to, to, `to for "${text}"`);
  });
}

test("comparisons", () => {
  const a = q("Compare my earnings this month with last month");
  assert.equal(a.period.kind, "this_month"); assert.equal(a.compare?.kind, "last_month");
  const b = q("Is mahine vs pichle mahine kharcha");
  assert.equal(b.metric, "expense"); assert.equal(b.period.kind, "this_month"); assert.equal(b.compare?.kind, "last_month");
  const c = q("pichle hafte se zyada kamaya kya is hafte");
  assert.equal(c.period.kind, "last_week"); assert.equal(c.compare?.kind, "this_week");
  const d = q("Pichle mahine se kitna zyada kharcha hua?");
  assert.equal(d.metric, "expense"); assert.equal(d.period.kind, "last_month"); assert.ok(d.compare);
});

test("unclear questions are not guessed", () => {
  for (const s of ["kitna hua?", "hello", "", "मेरा नाम क्या है", "what is the weather"]) {
    assert.equal(parseQuestion(s, TODAY).ok, false, s);
  }
});

const data = {
  incomes: [
    { amount: 650, date: "2026-12-18", source: "Delivery", platform: "Swiggy" },
    { amount: 400, date: "2026-12-18", source: "Delivery", platform: "Zomato" },
    { amount: 500, date: "2026-12-17", source: "Delivery", platform: "Swiggy" },
    { amount: 800, date: "2026-12-10", source: "Construction", platform: null },
    { amount: 1000, date: "2026-11-20", source: "Delivery", platform: "Zomato" },
  ],
  expenses: [
    { amount: 120, date: "2026-12-18", category: "food" },
    { amount: 300, date: "2026-12-16", category: "transport" },
    { amount: 60, date: "2026-12-15", category: "food" },
    { amount: 2000, date: "2026-11-05", category: "rent" },
  ],
  savings: [{ current_amount: 500 }, { current_amount: 1250 }],
};
const dayOf = (iso: string) => iso.slice(0, 10);
const ans = (text: string) => answer(q(text), data, dayOf);

test("answers add up real entries only", () => {
  assert.equal(ans("Aaj maine kitna kamaya?").total, 1050);
  assert.equal(ans("Aaj maine kitna kamaya?").count, 2);
  assert.deepEqual(ans("Aaj maine kitna kamaya?").parts, [{ key: "Swiggy", amount: 650 }, { key: "Zomato", amount: 400 }]);
  assert.equal(ans("is hafte ki kamai").total, 1550);
  assert.equal(ans("Swiggy se is hafte kitna mila").total, 1150);
  assert.equal(ans("Meri Zomato ki earning kitni hai?").total, 400); // this month only
  assert.equal(ans("pichle mahine kitna kamaya").total, 1000);
  assert.equal(ans("Delivery se is mahine kitna?").total, 1550);
  assert.equal(ans("Maine is week kitna kharch kiya?").total, 480);
  assert.equal(ans("Khane par kitna kharch hua?").total, 180);
  assert.deepEqual(ans("Which category did I spend the most on?").parts[0], { key: "transport", amount: 300 });
  assert.equal(ans("Maine kitna bachaya?").total, 1750);
  const s = ans("Aaj ka hisaab");
  assert.deepEqual([s.income, s.expense, s.left], [1050, 120, 930]);
  const c = ans("Compare my earnings this month with last month");
  assert.deepEqual([c.total, c.compareTotal], [2350, 1000]);
  assert.equal(ans("kal kitna kharch kiya").count, 0);
  assert.equal(ans("kal kitna kharch kiya").total, 0);
});

import { queryFromAi } from "../src/lib/ask.ts";

test("AI description is checked, never trusted blindly", () => {
  const a = queryFromAi({ metric: "income", period: "this_week", platform: "zomato" }, TODAY);
  assert.ok(a.ok); assert.equal((a as any).query.platform, "Zomato"); assert.equal((a as any).query.period.from, "2026-12-14");
  const b = queryFromAi({ metric: "expense", period: "date", date: "2027-01-05" }, TODAY); // future date
  assert.ok(b.ok); assert.equal((b as any).query.periodSaid, false); assert.equal((b as any).query.period.kind, "this_month");
  const c = queryFromAi({ metric: "unknown", period: "today" }, TODAY);
  assert.equal(c.ok, false);
  const d = queryFromAi({ metric: "expense", period: "last_n_days", n_days: 5, category: "poison" }, TODAY);
  assert.ok(d.ok); assert.equal((d as any).query.category, undefined); assert.equal((d as any).query.period.from, "2026-12-14");
  const e = queryFromAi({ metric: "income", period: "last_month", compare: "previous" }, TODAY);
  assert.ok(e.ok); assert.equal((e as any).query.compare.from, "2026-10-01");
});

import { readFileSync } from "node:fs";
import { answerText } from "../src/lib/ask-text.ts";

const i18nSrc = readFileSync(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");
const entryRe = /^\s*'([\w.\-]+)':\s*\{\s*en:\s*(['"`])((?:\\.|(?!\2).)*)\2,\s*hi:\s*(['"`])((?:\\.|(?!\4).)*)\4\s*\}/gm;
const dict = new Map<string, { en: string; hi: string }>();
for (const m of i18nSrc.matchAll(entryRe)) dict.set(m[1], { en: m[3].replace(/\\'/g, "'"), hi: m[5].replace(/\\'/g, "'") });
const deps = (lang: "en" | "hi") => ({
  lang,
  tr: (k: string) => { const e = dict.get(k); assert.ok(e, `missing i18n key ${k}`); return e[lang]; },
  catLabel: (c: string) => dict.get(`expense.${c}`)?.[lang] ?? c,
  workLabel: (w: string) => w,
  dateLabel: (k: string) => k,
});
const say = (text: string, lang: "en" | "hi") => answerText(ans(text), deps(lang));

test("answer sentences", () => {
  assert.deepEqual(say("Aaj maine kitna kamaya?", "en"), ["You earned ₹1,050 today.", "From your 2 entries."]);
  assert.deepEqual(say("Aaj maine kitna kamaya?", "hi"), ["आज आपने ₹1,050 कमाए।", "आपकी 2 एंट्री से।"]);
  assert.equal(say("Swiggy se is hafte kitna mila", "hi")[0], "इस हफ़्ते Swiggy से आपने ₹1,150 कमाए।");
  assert.equal(say("Meri Zomato ki earning kitni hai?", "en").at(-1), "You did not say when, so this is for this month.");
  assert.equal(say("kal kitna kharch kiya", "hi")[0], "कल खर्च की कोई एंट्री नहीं है।");
  assert.equal(say("Aaj ka hisaab", "en")[0], "Today: earned ₹1,050, spent ₹120, left ₹930.");
  assert.equal(say("Compare my earnings this month with last month", "en")[1], "That is ₹1,350 more than last month (₹1,000).");
  assert.equal(say("Which category did I spend the most on?", "en")[0].startsWith("Your biggest spending this month was"), true);
  assert.equal(say("Maine kitna bachaya?", "hi")[0], "आपने 2 बचत लक्ष्यों में ₹1,750 बचाए हैं।");
  assert.equal(say("pichle 10 din me kitna kamaya", "en")[0], "You earned ₹2,350 in the last 10 days.");
});

import { inOut } from "../src/lib/ask.ts";

test("money in vs out card agrees with Ask", () => {
  for (const [kind, text] of [["today", "aaj ka hisaab"], ["this_week", "is hafte ka hisaab"], ["this_month", "is mahine ka hisaab"]] as const) {
    const card = inOut(data, kind, TODAY, dayOf);
    const a = ans(text);
    assert.deepEqual([card.moneyIn, card.moneyOut, card.left], [a.income, a.expense, a.left], kind);
  }
  const w = inOut(data, "this_week", TODAY, dayOf);
  assert.deepEqual([w.moneyIn, w.moneyOut, w.left, w.entries], [1550, 480, 1070, 6]);
  const empty = inOut({ incomes: [], expenses: [], savings: [] }, "today", TODAY, dayOf);
  assert.deepEqual([empty.moneyIn, empty.moneyOut, empty.left, empty.entries], [0, 0, 0, 0]);
  const over = inOut({ incomes: [{ amount: 800, date: TODAY, source: "Delivery" }], expenses: [{ amount: 1100, date: TODAY, category: "rent" }], savings: [] }, "today", TODAY, dayOf);
  assert.equal(over.left, -300);
});
