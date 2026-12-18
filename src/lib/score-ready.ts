import { localDayKey } from "./dates.ts";

/** Days of income needed before the RozanaPay Score is shown. Before that there is no real data
 *  behind it, so the app shows progress ("1/3 days") instead of a discouraging "300 · very poor". */
export const SCORE_MIN_DAYS = 3;

/** Distinct days (IST) with at least one income entry. */
export function incomeDayCount(incomes: { date: string }[]): number {
  return new Set(incomes.map((i) => localDayKey(i.date))).size;
}

export function scoreStatus(incomes: { date: string }[]) {
  const days = incomeDayCount(incomes);
  return { ready: days >= SCORE_MIN_DAYS, days: Math.min(days, SCORE_MIN_DAYS), need: SCORE_MIN_DAYS };
}
