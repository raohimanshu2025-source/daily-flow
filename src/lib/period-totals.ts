import { periodFor } from "./ask.ts";
import { localDayKey } from "./dates.ts";

/** One meaning of "today / this week / this month" everywhere in the app:
 *  calendar days on the phone's clock (IST), weeks start Monday, months start on the 1st.
 *  Same rules as Ask and the Analytics "money in vs out" card. */
export type TileKind = "today" | "this_week" | "this_month";

export function periodTotal(rows: { amount: number; date: string }[], kind: TileKind, today: string = localDayKey()): number {
  const p = periodFor(kind, today);
  return rows.reduce((s, r) => { const k = localDayKey(r.date); return k >= p.from && k <= p.to ? s + r.amount : s; }, 0);
}

/** Day keys from Monday of this week up to today, newest first. */
export function thisWeekKeys(today: string = localDayKey()): string[] {
  const p = periodFor("this_week", today);
  const keys: string[] = [];
  for (let k = today; k >= p.from; ) { keys.push(k); const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); k = d.toISOString().slice(0, 10); }
  return keys;
}
