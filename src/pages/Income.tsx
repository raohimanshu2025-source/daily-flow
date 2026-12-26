import { useEffect, useState } from "react";
import { validAmount, type EntryDay } from "@/lib/dates";
import { localDayKey } from "@/lib/dates";
import { dateLocale } from "@/lib/i18n";
import { useCloseOnBack } from "@/lib/back-stack";
import { useIncomeLogs, useAddIncome, saveError } from "@/hooks/use-cloud-data";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import MobileLayout from "@/components/MobileLayout";
import { Plus, X, TrendingUp, Wallet, Smartphone, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { weekBy } from "@/lib/week-by-work";
import { periodTotal, thisWeekKeys } from "@/lib/period-totals";
import { PLATFORMS, PLATFORM_MAX, normalizePlatform } from "@/lib/platforms";

// Stored in English (data); shown in the chosen language.
import { SOURCES, sourceLabel } from "@/lib/sources";
import TrashEntryButton, { entryLine } from "@/components/TrashEntrySheet";


/** Big totals (₹1,00,000+) get a smaller font so they never spill out of the tile on small phones. */
const tileSize = (v: number) => { const n = `₹${v.toLocaleString("en-IN")}`.length; return n > 8 ? "text-sm" : n > 7 ? "text-base" : "text-base min-[360px]:text-lg"; };
export default function Income() {
  useLanguage();
  const navigate = useNavigate();
  // Opened from the home screen's "Add" button (/income?add=1): show the form straight away (UI review #7)
  const [day, setDay] = useState<EntryDay>("today"); // today / yesterday (UI review #6)
  const [showAdd, setShowAdd] = useState(() => new URLSearchParams(window.location.search).get("add") === "1");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") === "1") window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  useCloseOnBack(showAdd, () => setShowAdd(false));
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
  const [paymentType, setPaymentType] = useState<"cash" | "upi">("cash");
  const [platform, setPlatform] = useState<string | null>(null);
  const [otherApp, setOtherApp] = useState<string | null>(null); // typed name when "+ Other" is open
  const [weekMode, setWeekMode] = useState<"source" | "platform">("source");

  const { data: incomes = [], isSuccess: rowsLoaded } = useIncomeLogs();
  const addIncome = useAddIncome();

  const todayStr = localDayKey();
  // Same meaning of today / this week (Mon–today) / this month (1st–today) as Ask and Analytics
  const todayIncome = periodTotal(incomes, "today", todayStr);
  const weekIncome = periodTotal(incomes, "this_week", todayStr);
  const monthIncome = periodTotal(incomes, "this_month", todayStr);

  const sources = SOURCES;
  const weekKeys = thisWeekKeys(todayStr);
  const byWork = weekBy(incomes as any, weekKeys, weekMode);
  const rowLabel = (key: string) => (weekMode === "platform" ? (key || t('wk.noApp')) : sourceLabel(key));

  const handleAdd = async () => {
    if (!amount || !source) return;
    if (!validAmount(amount)) { toast.error(t('err.amountRange')); return; }
    try {
      await addIncome.mutateAsync({ amount: parseInt(amount), source, payment_type: paymentType, platform: normalizePlatform(otherApp ?? platform), day });
      setShowAdd(false);
      setAmount("");
      setSource("");
      setPlatform(null);
      setOtherApp(null);
      setDay("today");
      toast.success(t("toast.incomeAdded"));
    } catch (err: any) {
      toast.error(saveError(err));
    }
  };

  return (
    <MobileLayout>
      <div className="px-5 pt-6">
        <h1 className="text-xl font-bold text-foreground mb-4">{t('income.title')}</h1>

        <div className="grid grid-cols-3 gap-2 min-[360px]:gap-3 mb-6">
          {[
            { label: t('income.today'), value: todayIncome, color: "gradient-primary" },
            { label: t('income.thisWeek'), value: weekIncome, color: "gradient-accent" },
            { label: t('income.thisMonth'), value: monthIncome, color: "gradient-warm" },
          ].map((s) => (
            <div key={s.label} className={`${s.color} rounded-xl p-2.5 min-[360px]:p-3 text-primary-foreground min-w-0`}>
              <p className="text-xs opacity-70">{s.label}</p>
              <p className={`${tileSize(s.value)} font-bold whitespace-nowrap`}>{rowsLoaded ? `₹${s.value.toLocaleString("en-IN")}` : <span className="inline-block h-5 w-14 rounded-md bg-white/30 animate-pulse align-middle" aria-label="…" />}</p>
            </div>
          ))}
        </div>

        {/* This week by kind of work */}
        <div className="bg-card rounded-xl p-4 shadow-card mb-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold text-foreground">{t(weekMode === "platform" ? 'wk.titleApp' : 'wk.title')}</h3>
            <div className="flex rounded-full bg-muted p-0.5 shrink-0" role="tablist">
              {(["source", "platform"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={weekMode === m} onClick={() => setWeekMode(m)}
                  className={`min-h-11 px-4 py-2 rounded-full text-xs font-semibold transition-all ${weekMode === m ? "gradient-primary text-primary-foreground" : "text-muted-foreground"}`}>
                  {t(m === "source" ? 'wk.byWork' : 'wk.byApp')}
                </button>
              ))}
            </div>
          </div>
          {!rowsLoaded ? (
            <span className="block h-4 w-40 rounded-md bg-muted animate-pulse" aria-label="…" />
          ) : byWork.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('wk.empty')}</p>
          ) : (
            <div className="space-y-3">
              {byWork.rows.map((r) => (
                <div key={r.source}>
                  <div className="flex items-baseline justify-between text-sm mb-1">
                    <span className="font-medium text-foreground">{rowLabel(r.source)}</span>
                    <span className="font-bold text-foreground">₹{r.amount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full gradient-primary" style={{ width: `${Math.max(r.pct, 3)}%` }} />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {r.pct}% · {r.days === 1 ? t('wk.day') : t('wk.days').replace('{n}', String(r.days))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <button onClick={() => setShowAdd(true)}
          className="w-full py-3.5 rounded-xl gradient-primary text-primary-foreground font-semibold flex items-center justify-center gap-2 mb-6 active:scale-[0.98] transition-transform shadow-card">
          <Plus className="h-5 w-5" /> {t('income.addToday')}
        </button>

        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-foreground">{t('income.history')}</h3>
          <button onClick={() => navigate("/trash")} className="flex items-center gap-1 min-h-11 text-xs font-semibold text-muted-foreground px-3 py-2 rounded-lg active:bg-muted">
            <Trash2 className="h-3.5 w-3.5" /> {t('trash.link')}
          </button>
        </div>
        <div className="space-y-2">
          {incomes.slice(0, 20).map((inc) => (
            <div key={inc.id} className="flex items-center gap-3 bg-card rounded-xl p-3 shadow-card">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-success" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">{sourceLabel(inc.source)}{(inc as any).platform ? ` · ${(inc as any).platform}` : ""}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  {inc.payment_type === "cash" ? <Wallet className="h-3 w-3" /> : <Smartphone className="h-3 w-3" />}
                  {t((inc.payment_type || 'cash') === 'upi' ? 'pay.upi' : 'pay.cash')} · {new Date(inc.date).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                  {(inc as any).pending && <span className="ml-1 text-warning font-semibold">· {t("off.pending")}</span>}
                </p>
              </div>
              <p className="text-sm font-semibold text-success">+₹{inc.amount.toLocaleString("en-IN")}</p>
              <TrashEntryButton kind="income" id={inc.id} pending={(inc as any).pending} label={entryLine("income", inc, sourceLabel)} />
            </div>
          ))}
          {rowsLoaded && incomes.length === 0 && <p className="text-center text-muted-foreground py-8 text-sm">{t('common.noData')}</p>}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-foreground/50 z-[60] flex items-end">
          <div className="bg-card w-full max-w-md mx-auto rounded-t-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto overscroll-contain animate-slide-up">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-foreground">{t('dash.addIncome')}</h2>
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
                <label className="text-sm font-medium text-foreground mb-1 block">{t('income.source')}</label>
                <div className="flex flex-wrap gap-2">
                  {sources.map((s) => (
                    <button key={s} onClick={() => setSource(s)}
                      className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${source === s ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                      {sourceLabel(s)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t('income.app')}</label>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => (
                    <button key={p} onClick={() => { setPlatform(platform === p ? null : p); setOtherApp(null); }} aria-pressed={platform === p}
                      className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${platform === p ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                      {p}
                    </button>
                  ))}
                  <button onClick={() => { setOtherApp(otherApp === null ? "" : null); setPlatform(null); }} aria-pressed={otherApp !== null}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${otherApp !== null ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {t('income.appOther')}
                  </button>
                </div>
                {otherApp !== null && (
                  <input value={otherApp} onChange={(e) => setOtherApp(e.target.value.slice(0, PLATFORM_MAX))} placeholder={t('income.appOtherPh')} autoFocus
                    className="w-full mt-2 px-4 py-3 rounded-xl bg-muted text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
                )}
                <p className="text-[11px] text-muted-foreground mt-1.5">{t('income.appSkip')}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1 block">{t('income.paymentType')}</label>
                <div className="flex gap-3">
                  {(["cash", "upi"] as const).map((tp) => (
                    <button key={tp} onClick={() => setPaymentType(tp)}
                      className={`flex-1 py-3 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${paymentType === tp ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                      {tp === "cash" ? <Wallet className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
                      {t(tp === 'upi' ? 'pay.upi' : 'pay.cash')}
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={handleAdd} disabled={!amount || !source || addIncome.isPending}
                className="w-full py-4 rounded-xl gradient-primary text-primary-foreground font-bold text-lg disabled:opacity-40 active:scale-[0.98] transition-all mt-2">
                {addIncome.isPending ? t('form.adding') : t('dash.addIncome')}
              </button>
            </div>
          </div>
        </div>
      )}
    </MobileLayout>
  );
}
