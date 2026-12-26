import { useEffect, useState } from "react";
import { periodTotal } from "@/lib/period-totals";
import { validAmount, type EntryDay } from "@/lib/dates";
import { localDayKey } from "@/lib/dates";
import { dateLocale } from "@/lib/i18n";
import { useCloseOnBack } from "@/lib/back-stack";
import { useExpenses, useAddExpense, saveError } from "@/hooks/use-cloud-data";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import MobileLayout from "@/components/MobileLayout";
import { Plus, X, ShoppingCart, Car, Home, Heart, BookOpen, ShoppingBag, Zap, MoreHorizontal, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TrashEntryButton, { entryLine } from "@/components/TrashEntrySheet";
import { toast } from "sonner";

const categoryConfig: Record<string, { icon: any; color: string }> = {
  food: { icon: ShoppingCart, color: "bg-warning/10 text-warning" },
  transport: { icon: Car, color: "bg-primary/10 text-primary" },
  rent: { icon: Home, color: "bg-destructive/10 text-destructive" },
  medical: { icon: Heart, color: "bg-accent/10 text-accent" },
  education: { icon: BookOpen, color: "bg-info/10 text-info" },
  shopping: { icon: ShoppingBag, color: "bg-primary/10 text-primary" },
  utilities: { icon: Zap, color: "bg-warning/10 text-warning" },
  other: { icon: MoreHorizontal, color: "bg-muted text-muted-foreground" },
};

const categories = Object.keys(categoryConfig);


/** Big totals (₹1,00,000+) get a smaller font so they never spill out of the tile on small phones. */
const tileSize = (v: number) => { const n = `₹${v.toLocaleString("en-IN")}`.length; return n > 8 ? "text-sm" : n > 7 ? "text-base" : "text-base min-[360px]:text-lg"; };
export default function Expenses() {
  const navigate = useNavigate();
  useLanguage();
  // Opened from the home screen's "Add" button (/income?add=1): show the form straight away (UI review #7)
  const [day, setDay] = useState<EntryDay>("today"); // today / yesterday (UI review #6)
  const [showAdd, setShowAdd] = useState(() => new URLSearchParams(window.location.search).get("add") === "1");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") === "1") window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  useCloseOnBack(showAdd, () => setShowAdd(false));
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [note, setNote] = useState("");

  const { data: expenses = [], isSuccess: rowsLoaded } = useExpenses();
  const addExpense = useAddExpense();

  const todayStr = localDayKey();
  // Same meaning of today / this week (Mon–today) / this month (1st–today) as Ask and Analytics
  const todayTotal = periodTotal(expenses, "today", todayStr);
  const weekTotal = periodTotal(expenses, "this_week", todayStr);
  const monthTotal = periodTotal(expenses, "this_month", todayStr);

  const byCategory: Record<string, number> = {};
  expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + e.amount; });
  const topCategories = Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 4);

  const handleAdd = async () => {
    if (!amount) return;
    if (!validAmount(amount)) { toast.error(t('err.amountRange')); return; }
    try {
      await addExpense.mutateAsync({ amount: parseInt(amount), category, note: note || t(`expense.${category}`), day });
      setShowAdd(false);
      setAmount("");
      setNote("");
      setDay("today");
      toast.success(t("toast.expenseAdded"));
    } catch (err: any) { toast.error(saveError(err)); }
  };

  return (
    <MobileLayout>
      <div className="px-5 pt-6">
        <h1 className="text-xl font-bold text-foreground mb-4">{t('expense.title')}</h1>

        <div className="grid grid-cols-3 gap-2 min-[360px]:gap-3 mb-6">
          {[
            { label: t('income.today'), value: todayTotal, color: "gradient-warm" },
            { label: t('income.thisWeek'), value: weekTotal, color: "gradient-primary" },
            { label: t('income.thisMonth'), value: monthTotal, color: "gradient-accent" },
          ].map((s) => (
            <div key={s.label} className={`${s.color} rounded-xl p-2.5 min-[360px]:p-3 text-primary-foreground min-w-0`}>
              <p className="text-xs opacity-70">{s.label}</p>
              <p className={`${tileSize(s.value)} font-bold whitespace-nowrap`}>{rowsLoaded ? `₹${s.value.toLocaleString("en-IN")}` : <span className="inline-block h-5 w-14 rounded-md bg-white/30 animate-pulse align-middle" aria-label="…" />}</p>
            </div>
          ))}
        </div>

        {rowsLoaded && topCategories.length > 0 && (
          <div className="bg-card rounded-xl p-4 shadow-card mb-6">
            <h3 className="font-semibold text-foreground mb-3">{t('expense.category')}</h3>
            <div className="space-y-3">
              {topCategories.map(([cat, amt]) => {
                const config = categoryConfig[cat];
                const Icon = config?.icon || MoreHorizontal;
                const pct = monthTotal > 0 ? Math.round((amt / monthTotal) * 100) : 0;
                return (
                  <div key={cat} className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${config?.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-foreground">{t(`expense.${cat}`)}</span>
                        <span className="text-muted-foreground">₹{amt.toLocaleString("en-IN")}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted">
                        <div className="h-full rounded-full gradient-warm transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button onClick={() => setShowAdd(true)}
          className="w-full py-3.5 rounded-xl gradient-warm text-primary-foreground font-semibold flex items-center justify-center gap-2 mb-6 active:scale-[0.98] transition-transform shadow-card">
          <Plus className="h-5 w-5" /> {t('expense.addExpense')}
        </button>

        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-foreground">{t('expense.history')}</h3>
          <button onClick={() => navigate("/trash")} className="flex items-center gap-1 min-h-11 text-xs font-semibold text-muted-foreground px-3 py-2 rounded-lg active:bg-muted">
            <Trash2 className="h-3.5 w-3.5" /> {t('trash.link')}
          </button>
        </div>
        <div className="space-y-2">
          {expenses.slice(0, 20).map((exp) => {
            const config = categoryConfig[exp.category];
            const Icon = config?.icon || MoreHorizontal;
            return (
              <div key={exp.id} className="flex items-center gap-3 bg-card rounded-xl p-3 shadow-card">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${config?.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{exp.note}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(`expense.${exp.category}`)} · {new Date(exp.date).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                    {(exp as any).pending && <span className="ml-1 text-warning font-semibold">· {t("off.pending")}</span>}
                  </p>
                </div>
                <p className="text-sm font-semibold text-destructive">-₹{exp.amount.toLocaleString("en-IN")}</p>
                <TrashEntryButton kind="expense" id={exp.id} pending={(exp as any).pending} label={entryLine("expense", exp, (x) => x)} />
              </div>
            );
          })}
          {rowsLoaded && expenses.length === 0 && <p className="text-center text-muted-foreground py-8 text-sm">{t('common.noData')}</p>}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-foreground/50 z-[60] flex items-end">
          <div className="bg-card w-full max-w-md mx-auto rounded-t-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto overscroll-contain animate-slide-up">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-foreground">{t('expense.addExpense')}</h2>
              <button onClick={() => setShowAdd(false)}><X className="h-5 w-5 text-muted-foreground" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t('entry.when')}</label>
                <div className="flex gap-2" role="radiogroup">
                  {(["today", "yesterday"] as const).map((d) => (
                    <button key={d} type="button" role="radio" aria-checked={day === d} onClick={() => setDay(d)}
                      className={`flex-1 min-h-11 rounded-xl text-sm font-bold transition-all ${day === d ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                      {t(d === "today" ? 'entry.today' : 'entry.yesterday')}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t('income.amount')}</label>
                <input type="number" inputMode="numeric" step={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t("form.enterAmount")} autoFocus
                  className="w-full px-4 py-3.5 rounded-xl bg-muted text-foreground text-lg font-semibold placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t('expense.category')}</label>
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <button key={c} onClick={() => setCategory(c)}
                      className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${category === c ? "gradient-warm text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                      {t(`expense.${c}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t("form.note")}</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("form.notePh")}
                  className="w-full px-4 py-3.5 rounded-xl bg-muted text-foreground font-medium placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
              </div>
              <button onClick={handleAdd} disabled={!amount || addExpense.isPending}
                className="w-full py-4 rounded-xl gradient-warm text-primary-foreground font-bold text-lg disabled:opacity-40 active:scale-[0.98] transition-all mt-2">
                {addExpense.isPending ? t('form.adding') : t('expense.addExpense')}
              </button>
            </div>
          </div>
        </div>
      )}
    </MobileLayout>
  );
}
