// Calendar day in the phone's own time zone (India: IST), as "YYYY-MM-DD".
// Server timestamps are UTC; comparing UTC date strings put entries made between
// 00:00 and 05:30 IST on the wrong day.
export function localDayKey(d: Date | string = new Date()): string {
  const x = typeof d === "string" ? new Date(d) : d;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

/** Timestamp for a new income/expense entry: now, or this time yesterday (UI review #6).
 *  The server accepts entries dated up to 14 days back (guard_entry_date). */
export type EntryDay = "today" | "yesterday";
export function entryDate(day: EntryDay = "today", now: Date = new Date()): string {
  return day === "yesterday" ? new Date(now.getTime() - 86400000).toISOString() : now.toISOString();
}

/** Whole rupees from 1 to 1,00,000 per entry (the server enforces the same limit). */
export function validAmount(v: string | number): boolean {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) && n > 0 && n <= 100000;
}
