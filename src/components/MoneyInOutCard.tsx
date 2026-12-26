import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { t } from "@/lib/i18n";
import { localDayKey } from "@/lib/dates";
import { inOut } from "@/lib/ask";
import { rupees } from "@/lib/ask-text";
import { useLanguage } from "@/hooks/use-language";

type Kind = "today" | "this_week" | "this_month";

/** "पैसा आया, पैसा गया": money in, money out and what is left, from the person's own entries. */
export default function MoneyInOutCard({ incomes, expenses, loaded }: { incomes: any[]; expenses: any[]; loaded: boolean }) {
  useLanguage();
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>("this_week");
  const r = inOut({ incomes, expenses, savings: [] }, kind, localDayKey(), (iso) => localDayKey(iso));
  const max = Math.max(r.moneyIn, r.moneyOut, 1);
  const pct = (n: number) => `${Math.max(n > 0 ? 3 : 0, Math.round((n / max) * 100))}%`;
  const tabs: [Kind, string][] = [["today", "io.today"], ["this_week", "io.week"], ["this_month", "io.month"]];

  return (
    <div className="bg-card rounded-2xl p-4 shadow-card border border-border/50 mb-5">
      <h3 className="font-black text-foreground mb-3">{t("io.title")}</h3>
      <div className="flex rounded-full bg-muted p-1 mb-4" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={`flex-1 py-2 rounded-full text-xs font-bold transition-all ${kind === k ? "gradient-primary text-primary-foreground" : "text-muted-foreground"}`}>
            {t(label)}
          </button>
        ))}
      </div>

      {!loaded ? (
        <div className="h-24 rounded-xl bg-muted animate-pulse" aria-label="…" />
      ) : r.entries === 0 ? (
        <div className="text-center py-3">
          <p className="text-sm text-muted-foreground mb-3">{t(`io.empty.${kind}`)}</p>
          <button onClick={() => navigate("/income")} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl gradient-success text-white text-sm font-bold">
            <Plus className="h-4 w-4" /> {t("io.addIncome")}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-3">
            <div className="flex items-baseline justify-between text-sm mb-1">
              <span className="font-semibold text-foreground flex items-center gap-1"><ArrowDown className="h-4 w-4 text-success" /> {t("io.in")}</span>
              <span className="font-black text-foreground">{rupees(r.moneyIn)}</span>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-success" style={{ width: pct(r.moneyIn) }} /></div>
          </div>
          <div className="mb-4">
            <div className="flex items-baseline justify-between text-sm mb-1">
              <span className="font-semibold text-foreground flex items-center gap-1"><ArrowUp className="h-4 w-4 text-destructive" /> {t("io.out")}</span>
              <span className="font-black text-foreground">{rupees(r.moneyOut)}</span>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-destructive" style={{ width: pct(r.moneyOut) }} /></div>
          </div>
          {r.left >= 0 ? (
            <div className="flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-sm font-bold text-foreground">{t("io.left")}</span>
              <span className="text-xl font-black text-foreground">{rupees(r.left)}</span>
            </div>
          ) : (
            <div className="rounded-xl bg-warning/10 border border-warning/40 px-3 py-2.5">
              <p className="text-sm font-black text-foreground">{t("io.over").replace("{amount}", rupees(-r.left))}</p>
            </div>
          )}
        </>
      )}
      <p className="text-[11px] text-muted-foreground mt-3">{t("io.note")}</p>
    </div>
  );
}
