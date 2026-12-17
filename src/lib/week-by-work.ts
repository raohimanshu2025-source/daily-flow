// "This week by work": how the last 7 days' income splits across kinds of work
// (Delivery, Construction, ...). Pure function so it can be tested with node:test.
// Days are compared as IST day keys (YYYY-MM-DD), never as UTC timestamps.

export type IncomeRow = { amount: number; date: string; source: string };
export type WorkShare = { source: string; amount: number; days: number; pct: number };

/** dayKeys: the 7 day keys of the week (today and the 6 days before). */
export function weekByWork(incomes: IncomeRow[], dayKeys: string[]): { total: number; rows: WorkShare[] } {
  const inWeek = new Set(dayKeys);
  const map = new Map<string, { amount: number; days: Set<string> }>();
  for (const i of incomes) {
    const key = i.date.slice(0, 10);
    if (!inWeek.has(key) || !(i.amount > 0)) continue;
    const m = map.get(i.source) ?? { amount: 0, days: new Set<string>() };
    m.amount += i.amount;
    m.days.add(key);
    map.set(i.source, m);
  }
  const total = [...map.values()].reduce((s, m) => s + m.amount, 0);
  const rows = [...map.entries()]
    .map(([source, m]) => ({ source, amount: m.amount, days: m.days.size, pct: total ? Math.round((m.amount / total) * 100) : 0 }))
    .sort((a, b) => b.amount - a.amount);
  return { total, rows };
}
