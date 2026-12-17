import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Users, UserPlus, PenLine, Repeat } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { localDayKey } from "@/lib/dates";
import { pilotStats, type PilotStats } from "@/lib/pilot-stats";

// Admin-only: is the pilot working? Built from app_events (no amounts or text are stored there)
// and profile sign-up dates. Admin read access comes from RLS (has_role admin).

const WINDOW = 14;
const FEATURE_LABEL: Record<string, string> = {
  income_logged: "Logged income",
  expense_logged: "Logged an expense",
  savings_deposit: "Saved money",
  safe_to_spend_view: "Opened Safe to spend",
  invite_tap: "Tapped Tell a friend",
  first_steps_tap: "Used the 3-steps card",
  first_steps_close: "Closed the 3-steps card",
  lesson_open: "Opened a lesson",
  lesson_done: "Finished a lesson",
  benefits_result: "Checked govt schemes",
  benefit_link_open: "Opened a scheme link",
  eshram_howto: "Read e-Shram steps",
  eshram_link_open: "Opened e-Shram site",
  eshram_have: "Has e-Shram card",
  eshram_close: "Closed e-Shram card",
  reminder_on: "Turned reminder on",
  reminder_off: "Turned reminder off",
  reminder_denied: "Blocked reminder",
  course_suggest_open: "Opened course ideas",
  course_link_open: "Opened a course",
  save_suggestion_click: "Used a saving tip",
  loan_requested: "Asked for a loan",
  entry_trashed: "Moved an entry to Trash",
  entry_restored: "Restored an entry",
  ask_used: "Asked about their money",
};

export default function PilotTab() {
  const [stats, setStats] = useState<PilotStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hideTeam, setHideTeam] = useState(true);
  const [raw, setRaw] = useState<{ events: any[]; profiles: any[]; admins: string[] } | null>(null);

  useEffect(() => {
    const since = new Date(Date.now() - WINDOW * 86400000).toISOString();
    Promise.all([
      (supabase as any).from("app_events").select("user_id, name, created_at").gte("created_at", since).limit(20000),
      supabase.from("profiles").select("user_id, created_at"),
      (supabase as any).from("user_roles").select("user_id").eq("role", "admin"),
    ]).then(([ev, pr, ad]) => {
      const err = ev.error || pr.error || ad.error;
      if (err) { setError(err.message); return; }
      setRaw({ events: ev.data || [], profiles: pr.data || [], admins: (ad.data || []).map((r: any) => r.user_id) });
    });
  }, []);

  useEffect(() => {
    if (!raw) return;
    const days = Array.from({ length: WINDOW }, (_, i) => localDayKey(new Date(Date.now() - (WINDOW - 1 - i) * 86400000)));
    const events = raw.events.map((e) => ({ user_id: e.user_id, name: e.name, day: localDayKey(e.created_at) }));
    const signups = raw.profiles.map((p) => ({ user_id: p.user_id, day: localDayKey(p.created_at) }));
    setStats(pilotStats(events, signups, days, hideTeam ? new Set(raw.admins) : new Set()));
  }, [raw, hideTeam]);

  if (error) return <div className="bg-card rounded-2xl p-5 shadow-card text-sm text-destructive">Could not load pilot numbers: {error}</div>;
  if (!stats) return <div className="animate-pulse text-primary font-bold">Loading pilot numbers...</div>;

  const cards = [
    { label: "Sign-ups", value: stats.signups, sub: `${stats.signupsLast7} in the last 7 days`, icon: UserPlus, bg: "gradient-primary" },
    { label: "Active, last 7 days", value: stats.activeLast7, sub: "opened the app at least once", icon: Users, bg: "gradient-cool" },
    { label: "Logged income, last 7 days", value: stats.loggersLast7, sub: "at least one entry", icon: PenLine, bg: "gradient-warm" },
    { label: "Habit users, last 7 days", value: stats.habitUsersLast7, sub: "income on 3+ different days", icon: Repeat, bg: "gradient-success" },
  ];
  const chart = stats.daily.map((d) => ({ ...d, label: d.day.slice(8) + "/" + d.day.slice(5, 7) }));
  const empty = stats.daily.every((d) => d.active === 0 && d.signups === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          The pilot is working when habit users grow without reminders. Days are India time.
        </p>
        <label className="flex items-center gap-2 text-sm font-semibold text-foreground cursor-pointer">
          <input type="checkbox" checked={hideTeam} onChange={(e) => setHideTeam(e.target.checked)} className="h-4 w-4 accent-primary" />
          Hide team (admin) accounts
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-2xl p-5 shadow-card border border-border/50">
            <div className={`w-10 h-10 rounded-xl ${c.bg} flex items-center justify-center mb-3`}>
              <c.icon className="h-5 w-5 text-white" />
            </div>
            <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider">{c.label}</p>
            <p className="text-2xl font-black text-foreground mt-1">{c.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{c.sub}</p>
          </motion.div>
        ))}
      </div>

      <div className="bg-card rounded-2xl p-5 shadow-card border border-border/50">
        <h3 className="font-black text-foreground mb-1">Last 14 days</h3>
        <p className="text-xs text-muted-foreground mb-4">People active each day, and income entries made that day.</p>
        {empty ? (
          <p className="text-sm text-muted-foreground py-10 text-center">No activity yet. Numbers appear as pilot users join.</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="active" name="Active people" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="incomeEntries" name="Income entries" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="bg-card rounded-2xl p-5 shadow-card border border-border/50">
        <h3 className="font-black text-foreground mb-1">What people used, last 7 days</h3>
        <p className="text-xs text-muted-foreground mb-4">Most people first. Opening the app is not counted here.</p>
        {stats.features.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground uppercase tracking-wider">
                <th className="pb-2 font-bold">Feature</th>
                <th className="pb-2 font-bold text-right">People</th>
                <th className="pb-2 font-bold text-right">Times</th>
              </tr>
            </thead>
            <tbody>
              {stats.features.map((f) => (
                <tr key={f.name} className="border-t border-border/50">
                  <td className="py-2 text-foreground">{FEATURE_LABEL[f.name] ?? f.name}</td>
                  <td className="py-2 text-right font-bold text-foreground">{f.users}</td>
                  <td className="py-2 text-right text-muted-foreground">{f.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
