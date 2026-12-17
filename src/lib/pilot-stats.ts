// Pilot numbers for the admin "Pilot" tab, worked out from app_events and profiles.
// Pure, so it can be tested with node:test. Days are IST day keys (YYYY-MM-DD) made
// by the caller with localDayKey(); `days` lists the window, oldest first, today last.

export type PilotEvent = { user_id: string; name: string; day: string };
export type PilotStats = {
  signups: number;
  signupsLast7: number;
  activeLast7: number;          // opened the app or did anything
  loggersLast7: number;         // logged income at least once
  habitUsersLast7: number;      // logged income on 3+ different days
  daily: { day: string; active: number; incomeEntries: number; signups: number }[];
  features: { name: string; users: number; count: number }[]; // last 7 days, most users first
};

const NOT_FEATURES = new Set(["app_open", "client_error"]);

export function pilotStats(
  events: PilotEvent[],
  signupDays: { user_id: string; day: string }[],
  days: string[],
  exclude: Set<string> = new Set(),
): PilotStats {
  const ev = events.filter((e) => !exclude.has(e.user_id));
  const su = signupDays.filter((s) => !exclude.has(s.user_id));
  const last7 = new Set(days.slice(-7));
  const inWindow = new Set(days);

  const active = new Set<string>();
  const incomeDays = new Map<string, Set<string>>();
  const feat = new Map<string, { users: Set<string>; count: number }>();
  const daily = new Map(days.map((d) => [d, { active: new Set<string>(), incomeEntries: 0, signups: 0 }]));

  for (const e of ev) {
    const d = daily.get(e.day);
    if (d) {
      d.active.add(e.user_id);
      if (e.name === "income_logged") d.incomeEntries++;
    }
    if (!last7.has(e.day)) continue;
    active.add(e.user_id);
    if (e.name === "income_logged") {
      const s = incomeDays.get(e.user_id) ?? new Set<string>();
      s.add(e.day);
      incomeDays.set(e.user_id, s);
    }
    if (!NOT_FEATURES.has(e.name)) {
      const f = feat.get(e.name) ?? { users: new Set<string>(), count: 0 };
      f.users.add(e.user_id);
      f.count++;
      feat.set(e.name, f);
    }
  }
  for (const s of su) {
    const d = daily.get(s.day);
    if (d && inWindow.has(s.day)) d.signups++;
  }

  return {
    signups: su.length,
    signupsLast7: su.filter((s) => last7.has(s.day)).length,
    activeLast7: active.size,
    loggersLast7: incomeDays.size,
    habitUsersLast7: [...incomeDays.values()].filter((s) => s.size >= 3).length,
    daily: days.map((day) => {
      const d = daily.get(day)!;
      return { day, active: d.active.size, incomeEntries: d.incomeEntries, signups: d.signups };
    }),
    features: [...feat.entries()]
      .map(([name, f]) => ({ name, users: f.users.size, count: f.count }))
      .sort((a, b) => b.users - a.users || b.count - a.count),
  };
}
