import { localDayKey } from "./dates.ts";

/**
 * Days in a row (phone's calendar, IST in India) with at least one income entry.
 * If nothing is logged yet today, the streak still counts up to yesterday,
 * so it only breaks after a whole day is missed.
 */
export function incomeStreak(dates: (string | Date)[], now: Date = new Date()): { days: number; loggedToday: boolean } {
  const logged = new Set(dates.map((d) => localDayKey(d)));
  const loggedToday = logged.has(localDayKey(now));
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!loggedToday) day.setDate(day.getDate() - 1);
  let days = 0;
  while (logged.has(localDayKey(day)) && days < 3660) {
    days++;
    day.setDate(day.getDate() - 1);
  }
  return { days, loggedToday };
}
