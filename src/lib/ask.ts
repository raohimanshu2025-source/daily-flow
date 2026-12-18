// "Ask about my money": turns a question (Hindi, English or Hinglish) into a small query,
// then adds up the person's OWN entries with plain code. No AI is involved here, and no
// number is ever guessed. Pure functions so they can be tested with node:test.
// Days are day keys (YYYY-MM-DD) in the phone's local time (India time for our users);
// weeks start on Monday.
import { findPlatform } from "./platforms.ts";

export type Metric = "income" | "expense" | "savings" | "summary";
export type PeriodKind = "today" | "yesterday" | "this_week" | "last_week" | "this_month" | "last_month" | "this_year" | "last_n_days" | "date";
export type Period = { kind: PeriodKind; from: string; to: string; n?: number; date?: string };
export type AskQuery = {
  metric: Metric;
  period: Period;
  periodSaid: boolean;          // false = we used the default (this month)
  compare?: Period;             // compare against this period
  top?: "category" | "app" | "work";
  platform?: string;            // income from one app
  source?: string;              // income from one kind of work
  category?: string;            // spending in one category
};
export type ParseResult = { ok: true; query: AskQuery } | { ok: false; reason: "unclear" };

// ---------- dates (pure, on YYYY-MM-DD keys) ----------
const toDate = (k: string) => new Date(`${k}T00:00:00Z`);
const toKey = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (k: string, n: number) => { const d = toDate(k); d.setUTCDate(d.getUTCDate() + n); return toKey(d); };
const weekday = (k: string) => (toDate(k).getUTCDay() + 6) % 7; // Monday = 0
const monthStart = (k: string) => `${k.slice(0, 8)}01`;
const prevMonthEnd = (k: string) => addDays(monthStart(k), -1);

export function periodFor(kind: PeriodKind, today: string, n?: number, date?: string): Period {
  switch (kind) {
    case "today": return { kind, from: today, to: today };
    case "yesterday": { const y = addDays(today, -1); return { kind, from: y, to: y }; }
    case "this_week": return { kind, from: addDays(today, -weekday(today)), to: today };
    case "last_week": { const mon = addDays(today, -weekday(today) - 7); return { kind, from: mon, to: addDays(mon, 6) }; }
    case "this_month": return { kind, from: monthStart(today), to: today };
    case "last_month": { const end = prevMonthEnd(today); return { kind, from: monthStart(end), to: end }; }
    case "this_year": return { kind, from: `${today.slice(0, 4)}-01-01`, to: today };
    case "last_n_days": { const k = Math.max(1, Math.min(366, n ?? 7)); return { kind, n: k, from: addDays(today, -(k - 1)), to: today }; }
    case "date": return { kind, date, from: date!, to: date! };
  }
}

/** The period just before, for "compared with". */
export function previousPeriod(p: Period, today: string): Period {
  switch (p.kind) {
    case "today": return periodFor("yesterday", today);
    case "yesterday": case "date": { const d = addDays(p.from, -1); return { kind: "date", date: d, from: d, to: d }; }
    case "this_week": return periodFor("last_week", today);
    case "last_week": { const mon = addDays(p.from, -7); return { kind: "date", from: mon, to: addDays(mon, 6) }; }
    case "this_month": return periodFor("last_month", today);
    case "last_month": { const end = addDays(p.from, -1); return { kind: "date", from: monthStart(end), to: end }; }
    case "this_year": { const y = Number(today.slice(0, 4)) - 1; return { kind: "date", from: `${y}-01-01`, to: `${y}-12-31` }; }
    case "last_n_days": { const n = p.n ?? 7; return { kind: "date", n, from: addDays(p.from, -n), to: addDays(p.from, -1) }; }
  }
}

// ---------- reading the question ----------
const DEVANAGARI_DIGITS = "०१२३४५६७८९";
function clean(text: string): string {
  return String(text ?? "")
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .toLowerCase()
    .replace(/[?.!,।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const has = (s: string, words: string[]) => words.some((w) => new RegExp(`(^|[^\\p{L}\\p{M}])${w}($|[^\\p{L}\\p{M}])`, "u").test(s));

const W = {
  income: ["kamaya", "kamaye", "kamaaya", "kamaaye", "kamai", "kamaai", "kamayi", "kamaee", "earn", "earned", "earning", "earnings", "income", "aay", "aamdani", "amdani", "payout", "कमाया", "कमाए", "कमाई", "कमाये", "आय", "आमदनी", "कमायी"],
  expense: ["kharch", "kharcha", "kharche", "kharchaa", "spend", "spent", "spending", "expense", "expenses", "खर्च", "खर्चा", "खर्चे", "ख़र्च", "ख़र्चा"],
  savings: ["bachaya", "bachaaya", "bachat", "saving", "savings", "saved", "बचाया", "बचत", "बचाए"],
  summary: ["hisaab", "hisab", "summary", "हिसाब", "सारांश", "sab kuch", "pura"],
  compare: ["compare", "vs", "versus", "tulna", "तुलना", "zyada", "jyada", "ज़्यादा", "ज्यादा", "kam", "कम", "more", "less", "than", "badha", "ghata", "बढ़ा", "घटा"],
  top: ["sabse zyada", "sabse jyada", "sabse adhik", "सबसे ज़्यादा", "सबसे ज्यादा", "सबसे अधिक", "most", "highest", "biggest", "which category", "kis cheez", "किस चीज़", "किस पर", "kis par", "kis app", "किस ऐप", "which app"],
};

const PERIODS: [PeriodKind, string[]][] = [
  ["last_week", ["pichle hafte", "pichhle hafte", "pichle week", "last week", "पिछले हफ़्ते", "पिछले हफ्ते", "पिछले सप्ताह", "pichla hafta", "pichhla hafta"]],
  ["last_month", ["pichle mahine", "pichhle mahine", "pichle month", "last month", "पिछले महीने", "पिछला महीना", "pichla mahina"]],
  ["this_week", ["is hafte", "iss hafte", "is week", "this week", "इस हफ़्ते", "इस हफ्ते", "इस सप्ताह", "hafte", "hafta", "week", "हफ़्ते", "हफ्ते"]],
  ["this_month", ["is mahine", "iss mahine", "is month", "this month", "इस महीने", "mahine", "mahina", "month", "महीने", "महीना"]],
  ["this_year", ["is saal", "iss saal", "this year", "इस साल", "saal", "year", "साल"]],
  ["yesterday", ["kal", "yesterday", "कल", "bita kal"]],
  ["today", ["aaj", "aj", "today", "आज"]],
];

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  "जनवरी": 1, "फ़रवरी": 2, "फरवरी": 2, "मार्च": 3, "अप्रैल": 4, "मई": 5, "जून": 6, "जुलाई": 7, "अगस्त": 8, "सितंबर": 9, "सितम्बर": 9, "अक्टूबर": 10, "नवंबर": 11, "नवम्बर": 11, "दिसंबर": 12, "दिसम्बर": 12,
};

function findDate(s: string, today: string): string | null {
  const m = s.match(/(\d{1,2})\s*(?:st|nd|rd|th)?\s+([a-z]+|[\u0900-\u097F]+)/u) ?? null;
  if (!m) return null;
  const day = Number(m[1]); const mon = MONTHS[m[2]];
  if (!mon || day < 1 || day > 31) return null;
  let y = Number(today.slice(0, 4));
  const key = (yy: number) => `${yy}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (key(y) > today) y -= 1; // "15 December" said in January means last December
  const k = key(y);
  return toKey(toDate(k)) === k ? k : null; // drops 31 Feb etc.
}

/** Every period said in the question, in the order it was said. */
function findPeriods(s: string, today: string): Period[] {
  const found: { at: number; p: Period }[] = [];
  let rest = s;
  const blank = (re: RegExp) => { rest = rest.replace(re, (x) => " ".repeat(x.length)); };
  const nDays = /(?:pichle|pichhle|last|पिछले|past)\s+(\d{1,3})\s*(?:dino|dinon|din|days|day|दिनों|दिन)/u;
  const n = rest.match(nDays);
  if (n) { found.push({ at: n.index ?? 0, p: periodFor("last_n_days", today, Number(n[1])) }); blank(nDays); }
  const d = findDate(rest, today);
  if (d) { found.push({ at: rest.search(/\d/), p: periodFor("date", today, undefined, d) }); }
  // Longer phrases first ("pichle hafte" before "hafte"); each kind is read once.
  for (const [kind, words] of PERIODS) {
    for (const w of words) {
      const re = new RegExp(`(^|[^\\p{L}\\p{M}])${w}($|[^\\p{L}\\p{M}])`, "u");
      const m = rest.match(re);
      if (!m) continue;
      found.push({ at: m.index ?? 0, p: periodFor(kind, today) });
      blank(re);
      break;
    }
  }
  return found.sort((x, y) => x.at - y.at).map((f) => f.p);
}

const CATEGORY_WORDS: Record<string, string[]> = {
  food: ["khana", "khane", "khaane", "food", "nashta", "chai", "खाना", "खाने", "नाश्ता", "चाय", "ration", "राशन"],
  transport: ["transport", "petrol", "diesel", "bus", "train", "पेट्रोल", "किराया-भाड़ा", "auto kiraya", "travel"],
  rent: ["rent", "kiraya", "किराया", "ghar ka kiraya"],
  medical: ["dawai", "dawa", "medical", "doctor", "hospital", "दवा", "दवाई", "डॉक्टर"],
  education: ["school", "fees", "fee", "padhai", "education", "पढ़ाई", "स्कूल", "फीस"],
  shopping: ["shopping", "kapde", "kapda", "कपड़े", "खरीदारी"],
  utilities: ["bijli", "light bill", "bill", "recharge", "mobile", "बिजली", "रिचार्ज", "बिल"],
};
const WORK_WORDS: Record<string, string[]> = {
  Delivery: ["delivery", "डिलीवरी"],
  Construction: ["construction", "nirman", "majdoori", "mazdoori", "निर्माण", "मज़दूरी", "मजदूरी"],
  "Auto Driving": ["auto chalana", "auto driving", "driving", "ऑटो", "ड्राइविंग"],
  "Shop Work": ["shop", "dukan", "dukaan", "दुकान"],
  Painting: ["painting", "paint", "पेंटिंग"],
};
const findIn = (s: string, table: Record<string, string[]>) => {
  for (const [k, words] of Object.entries(table)) if (has(s, words)) return k;
  return undefined;
};

export function parseQuestion(text: string, today: string): ParseResult {
  const s = clean(text);
  if (!s) return { ok: false, reason: "unclear" };
  const isTop = has(s, W.top);
  const isSummary = has(s, W.summary);
  const isSavings = has(s, W.savings);
  const isExpense = has(s, W.expense);
  const isIncome = has(s, W.income);
  let metric: Metric | null = isSummary ? "summary" : isSavings && !isExpense && !isIncome ? "savings" : isExpense ? "expense" : isIncome ? "income" : null;

  const platform = findPlatform(s) ?? undefined;
  const category = findIn(s, CATEGORY_WORDS);
  if (!metric && platform) metric = "income";      // "Zomato kitna?"
  if (!metric && category) metric = "expense";      // "khane par kitna?"
  if (!metric && findIn(s, WORK_WORDS)) metric = "income"; // "Delivery se kitna?"
  if (!metric) return { ok: false, reason: "unclear" };

  const periods = findPeriods(s, today);
  const periodSaid = periods.length > 0;
  const period = periods[0] ?? periodFor("this_month", today);
  const q: AskQuery = { metric, period, periodSaid };

  if (metric === "income") {
    if (platform) q.platform = platform;
    else { const w = findIn(s, WORK_WORDS); if (w) q.source = w; }
    if (isTop) q.top = has(s, ["kis kaam", "which work", "किस काम"]) ? "work" : "app";
  }
  if (metric === "expense") {
    if (isTop) q.top = "category";
    else if (category) q.category = category;
  }
  const wantsCompare = !isTop && (periods.length >= 2 || has(s, W.compare));
  if (wantsCompare && metric !== "savings") q.compare = periods[1] ?? previousPeriod(period, today);
  return { ok: true, query: q };
}

// ---------- adding up ----------
export type IncomeRow = { amount: number; date: string; source: string; platform?: string | null };
export type ExpenseRow = { amount: number; date: string; category: string };
export type Data = { incomes: IncomeRow[]; expenses: ExpenseRow[]; savings: { current_amount: number }[] };
export type Part = { key: string; amount: number };
export type AskResult = {
  query: AskQuery;
  total: number;
  count: number;
  parts: Part[];                 // breakdown, biggest first (by app / category / work)
  income?: number; expense?: number; left?: number; // summary
  compareTotal?: number; compareCount?: number;
  goals?: number;                // savings
};

const inP = (day: string, p: Period) => day >= p.from && day <= p.to;
const group = <T,>(rows: T[], key: (r: T) => string, amount: (r: T) => number): Part[] => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + amount(r));
  return [...m.entries()].map(([key, a]) => ({ key, amount: a })).sort((a, b) => b.amount - a.amount);
};

export function answer(q: AskQuery, data: Data, dayOf: (iso: string) => string): AskResult {
  if (q.metric === "savings") {
    const total = data.savings.reduce((s, g) => s + (g.current_amount || 0), 0);
    return { query: q, total, count: data.savings.length, parts: [], goals: data.savings.length };
  }
  const pickIncome = (p: Period) => data.incomes.filter((r) => inP(dayOf(r.date), p)
    && (!q.platform || r.platform === q.platform) && (!q.source || r.source === q.source));
  const pickExpense = (p: Period) => data.expenses.filter((r) => inP(dayOf(r.date), p) && (!q.category || r.category === q.category));
  const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

  if (q.metric === "summary") {
    const inc = pickIncome(q.period), exp = pickExpense(q.period);
    const income = sum(inc), expense = sum(exp);
    return { query: q, total: income - expense, count: inc.length + exp.length, parts: [], income, expense, left: income - expense };
  }
  const rows = q.metric === "income" ? pickIncome(q.period) : pickExpense(q.period);
  const res: AskResult = { query: q, total: sum(rows), count: rows.length, parts: [] };
  if (q.metric === "income") {
    const inc = rows as IncomeRow[];
    res.parts = q.top === "work" ? group(inc, (r) => r.source, (r) => r.amount) : group(inc, (r) => r.platform ?? "", (r) => r.amount);
  } else {
    res.parts = group(rows as ExpenseRow[], (r) => r.category, (r) => r.amount);
  }
  if (q.compare) {
    const c = q.metric === "income" ? pickIncome(q.compare) : pickExpense(q.compare);
    res.compareTotal = sum(c); res.compareCount = c.length;
  }
  return res;
}

// ---------- from the AI's description (used only when the phone cannot read the question) ----------
export type AiAsk = {
  transcript?: string; metric?: string; period?: string; n_days?: number; date?: string;
  platform?: string; work?: string; category?: string; compare?: string; top?: string;
};
const CATS = ["food", "transport", "rent", "medical", "education", "shopping", "utilities", "other"];
const WORKS = ["Delivery", "Construction", "Auto Driving", "Shop Work", "Painting"];

export function queryFromAi(ai: AiAsk, today: string): ParseResult {
  const metric = (["income", "expense", "savings", "summary"] as const).find((m) => m === ai.metric);
  if (!metric) return { ok: false, reason: "unclear" };
  const kinds: PeriodKind[] = ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "last_n_days", "date"];
  const kind = kinds.find((k) => k === ai.period);
  let period: Period | null = null;
  if (kind === "date") {
    const d = String(ai.date ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today && toKey(toDate(d)) === d) period = periodFor("date", today, undefined, d);
  } else if (kind === "last_n_days") {
    if ((ai.n_days ?? 0) >= 1) period = periodFor("last_n_days", today, ai.n_days);
  } else if (kind) period = periodFor(kind, today);
  const q: AskQuery = { metric, period: period ?? periodFor("this_month", today), periodSaid: !!period };
  if (metric === "income") {
    const p = findPlatform(String(ai.platform ?? ""));
    if (p) q.platform = p;
    else if (WORKS.includes(String(ai.work))) q.source = String(ai.work);
    if (ai.top === "app" || ai.top === "work") q.top = ai.top;
  }
  if (metric === "expense") {
    if (ai.top === "category") q.top = "category";
    else if (CATS.includes(String(ai.category))) q.category = String(ai.category);
  }
  if (ai.compare === "previous" && metric !== "savings" && !q.top) q.compare = previousPeriod(q.period, today);
  return { ok: true, query: q };
}

/** Money in, money out and what is left for today / this week / this month.
 *  Uses the same adding-up as "Ask", so the Analytics card and Ask always agree. */
export function inOut(data: Data, kind: "today" | "this_week" | "this_month", today: string, dayOf: (iso: string) => string) {
  const q: AskQuery = { metric: "summary", period: periodFor(kind, today), periodSaid: true };
  const r = answer(q, data, dayOf);
  return { moneyIn: r.income ?? 0, moneyOut: r.expense ?? 0, left: r.left ?? 0, entries: r.count, period: q.period };
}
