// Turns an AskResult into one or two plain sentences. All words come from i18n.ts (passed in as
// `tr`), all numbers from the result. Pure, so it can be tested with node:test.
import type { AskResult, Period } from "./ask.ts";

export type TextDeps = {
  lang: "en" | "hi";
  tr: (key: string) => string;
  catLabel: (category: string) => string;
  workLabel: (work: string) => string;
  dateLabel: (dayKey: string) => string; // "15 Dec" / "15 दिस॰"
};

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function periodLabel(p: Period, d: TextDeps): string {
  if (p.kind === "last_n_days") return fill(d.tr("ask.p.lastN"), { n: String(p.n ?? 7) });
  if (p.kind === "date") {
    return p.from === p.to
      ? fill(d.tr("ask.p.date"), { date: d.dateLabel(p.from) })
      : fill(d.tr("ask.p.range"), { from: d.dateLabel(p.from), to: d.dateLabel(p.to) });
  }
  return d.tr(`ask.p.${p.kind}`);
}

/** Returns the answer as separate lines: the main sentence first. */
export function answerText(r: AskResult, d: TextDeps): string[] {
  const q = r.query;
  const period = periodLabel(q.period, d);
  const out: string[] = [];
  const v = (extra: Record<string, string> = {}) => ({ period, amount: rupees(r.total), ...extra });

  if (q.metric === "savings") {
    out.push(r.goals ? fill(d.tr("ask.savings"), { amount: rupees(r.total), n: String(r.goals) }) : d.tr("ask.savingsNone"));
    return out;
  }
  if (q.metric === "summary") {
    out.push(cap(fill(d.tr("ask.summary"), { period, income: rupees(r.income ?? 0), expense: rupees(r.expense ?? 0), left: rupees(r.left ?? 0) })));
    if (!q.periodSaid) out.push(d.tr("ask.defaultPeriod"));
    return out;
  }
  const isIncome = q.metric === "income";
  if (r.count === 0) {
    out.push(cap(fill(d.tr(isIncome ? "ask.noneIncome" : "ask.noneExpense"), { period })));
  } else if (q.top) {
    const best = r.parts[0];
    const name = q.top === "category" ? d.catLabel(best.key) : q.top === "work" ? d.workLabel(best.key) : best.key || d.tr("wk.noApp");
    out.push(cap(fill(d.tr(q.top === "category" ? "ask.topCat" : "ask.topApp"), { period, name, amount: rupees(best.amount), total: rupees(r.total) })));
  } else if (isIncome && q.platform) {
    out.push(cap(fill(d.tr("ask.incomeFrom"), v({ name: q.platform }))));
  } else if (isIncome && q.source) {
    out.push(cap(fill(d.tr("ask.incomeFrom"), v({ name: d.workLabel(q.source) }))));
  } else if (!isIncome && q.category) {
    out.push(cap(fill(d.tr("ask.expenseOn"), v({ name: d.catLabel(q.category) }))));
  } else {
    out.push(cap(fill(d.tr(isIncome ? "ask.income" : "ask.expense"), v())));
  }

  if (q.compare && r.compareTotal !== undefined) {
    const prev = periodLabel(q.compare, d);
    const diff = r.total - r.compareTotal;
    const key = diff > 0 ? "ask.more" : diff < 0 ? "ask.less" : "ask.same";
    out.push(cap(fill(d.tr(key), { prev, prevAmount: rupees(r.compareTotal), diff: rupees(Math.abs(diff)) })));
  }
  if (r.count > 0) out.push(fill(d.tr(r.count === 1 ? "ask.fromOne" : "ask.fromMany"), { n: String(r.count) }));
  if (!q.periodSaid) out.push(d.tr("ask.defaultPeriod"));
  return out;
}
