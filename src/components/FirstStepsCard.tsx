import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronRight, X, Rocket } from "lucide-react";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { track } from "@/lib/track";
import { firstSteps } from "@/lib/first-steps";

// Shown to new users until all three steps are done or they close it (per device).
const KEY = "rozanapay_firststeps_v1";
function closed(): boolean {
  try { return localStorage.getItem(KEY) === "closed"; } catch { return false; }
}

export default function FirstStepsCard({ incomes, expenses, goals, loaded }: { incomes: number; expenses: number; goals: number; loaded: boolean }) {
  useLanguage();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(closed());
  const { steps, doneCount, allDone } = firstSteps({ incomes, expenses, goals });
  // Wait for real data, so people who already have entries never see it flash.
  if (!loaded || hidden || allDone) return null;

  const close = () => {
    try { localStorage.setItem(KEY, "closed"); } catch { /* ignore */ }
    setHidden(true);
    track("first_steps_close", { done: doneCount });
  };

  return (
    <div className="relative bg-card rounded-2xl p-4 shadow-card border border-primary/30 mb-5">
      <button aria-label={t("rem.close")} onClick={close}
        className="absolute top-3 right-3 w-7 h-7 rounded-full bg-muted flex items-center justify-center">
        <X className="h-3.5 w-3.5 text-muted-foreground" />
      </button>
      <div className="flex items-start gap-3 pr-6 mb-3">
        <div className="w-11 h-11 rounded-xl gradient-primary flex items-center justify-center shrink-0">
          <Rocket className="h-5 w-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-black text-foreground text-sm">{t("fs.title")}</p>
          <p className="text-xs text-muted-foreground font-semibold">{t("fs.progress").replace("{n}", String(doneCount))}</p>
        </div>
      </div>
      <div className="space-y-2">
        {steps.map((s, k) => (
          <button
            key={s.id}
            disabled={s.done}
            onClick={() => { track("first_steps_tap", { step: s.id }); navigate(s.path); }}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-transform ${s.done ? "bg-success/10" : "bg-muted/60 active:scale-[0.98]"}`}
          >
            <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-black ${s.done ? "bg-success text-white" : "bg-primary text-primary-foreground"}`}>
              {s.done ? <Check className="h-4 w-4" /> : k + 1}
            </span>
            <span className={`flex-1 text-sm font-semibold ${s.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{t(`fs.${s.id}`)}</span>
            {!s.done && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
          </button>
        ))}
      </div>
    </div>
  );
}
