import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Info } from "lucide-react";
import MobileLayout from "@/components/MobileLayout";
import { t, dateLocale } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useCoins } from "@/hooks/use-coins";

// RozanaPay Coins: points for good money habits. No cash value (see migration 20261212020000).
const WAYS = [
  { key: "income_day", emoji: "💰", coins: 10, to: "/income" },
  { key: "streak_7", emoji: "🔥", coins: 25, to: "/income" },
  { key: "lesson", emoji: "🎓", coins: 10, to: "/skills" },
  { key: "eshram", emoji: "🪪", coins: 50, to: "/benefits" },
  { key: "profile", emoji: "👤", coins: 20, to: "/onboarding/profile" },
  { key: "kyc", emoji: "✅", coins: 50, to: "/kyc" },
] as const;

export default function Rewards() {
  useLanguage();
  const navigate = useNavigate();
  const { data, isLoading } = useCoins();
  const balance = data?.balance ?? 0;
  const rows = data?.rows ?? [];

  return (
    <MobileLayout>
      <div className="px-5 pt-6 pb-28">
        <div className="flex items-center gap-3 mb-5">
          <button onClick={() => navigate(-1)} aria-label={t("nudge.back")}
            className="w-9 h-9 shrink-0 rounded-xl bg-muted flex items-center justify-center">
            <ArrowLeft className="h-4 w-4 text-foreground" />
          </button>
          <h1 className="text-xl font-black text-foreground">{t("coins.title")}</h1>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="gradient-warm rounded-3xl p-6 text-white shadow-card mb-5">
          <p className="text-xs font-bold uppercase tracking-wide opacity-90">{t("coins.yours")}</p>
          <p className="text-5xl font-black mt-1">🪙 {isLoading ? "…" : balance.toLocaleString("en-IN")}</p>
          <p className="text-xs font-semibold opacity-90 mt-2">{t("coins.tagline")}</p>
        </motion.div>

        <h2 className="font-black text-foreground mb-3">{t("coins.howTitle")}</h2>
        <div className="space-y-2 mb-6">
          {WAYS.map((w) => (
            <button key={w.key} onClick={() => navigate(w.to)}
              className="w-full flex items-center gap-3 bg-card rounded-2xl p-3.5 shadow-card text-left">
              <span className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-lg shrink-0" aria-hidden="true">{w.emoji}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-foreground">{t(`coins.way.${w.key}`)}</span>
                <span className="block text-[11px] text-muted-foreground">{t(`coins.wayNote.${w.key}`)}</span>
              </span>
              <span className="text-sm font-black text-primary shrink-0">+{w.coins}</span>
            </button>
          ))}
        </div>

        <h2 className="font-black text-foreground mb-3">{t("coins.history")}</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground bg-card rounded-2xl p-4 shadow-card mb-6">{t("coins.empty")}</p>
        ) : (
          <div className="bg-card rounded-2xl shadow-card divide-y divide-border mb-6">
            {rows.slice(0, 30).map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">{t(`coins.way.${r.reason}`)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                  </p>
                </div>
                <span className="text-sm font-black text-success">+{r.amount}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2 bg-muted/60 rounded-2xl p-4">
          <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-[11px] text-muted-foreground leading-relaxed">{t("coins.rules")}</p>
        </div>
      </div>
    </MobileLayout>
  );
}
