import { useNavigate } from "react-router-dom";
import { Flame, ChevronRight } from "lucide-react";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { incomeStreak } from "@/lib/streak";

/**
 * Dashboard habit nudge: days in a row with an income entry.
 * Only a count — no money, prizes or score points are attached to it.
 */
export default function StreakCard({ dates }: { dates: string[] }) {
  useLanguage();
  const navigate = useNavigate();
  const { days, loggedToday } = incomeStreak(dates);
  const title = days > 0 ? t("streak.days").replace("{n}", String(days)) : t("streak.start");
  const body = loggedToday ? t("streak.doneToday") : days > 0 ? t("streak.keep") : t("streak.startBody");

  return (
    <button
      onClick={() => !loggedToday && navigate("/income")}
      className="w-full flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card border border-orange/30 mb-5 text-left"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${days > 0 ? "gradient-warm" : "bg-muted"}`}>
        <Flame className={`h-5 w-5 ${days > 0 ? "text-white" : "text-muted-foreground"}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-black text-foreground text-sm">{title}</p>
        <p className="text-xs text-muted-foreground font-semibold">{body}</p>
        {days > 0 && (
          <div className="flex gap-1 mt-2" aria-hidden="true">
            {Array.from({ length: 7 }).map((_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < Math.min(days, 7) ? "bg-orange" : "bg-muted"}`} />
            ))}
          </div>
        )}
      </div>
      {!loggedToday && <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
    </button>
  );
}
