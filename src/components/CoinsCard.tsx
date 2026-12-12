import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useCoins } from "@/hooks/use-coins";

/** Dashboard: coin balance + where to learn how to earn more. */
export default function CoinsCard() {
  useLanguage();
  const navigate = useNavigate();
  const { data } = useCoins();
  const balance = data?.balance ?? 0;
  return (
    <button
      onClick={() => navigate("/rewards")}
      className="w-full flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card border border-accent/40 mb-5 text-left"
    >
      <div className="w-11 h-11 rounded-xl gradient-warm flex items-center justify-center shrink-0 text-xl" aria-hidden="true">🪙</div>
      <div className="flex-1 min-w-0">
        <p className="font-black text-foreground text-sm">
          {t("coins.balance").replace("{n}", balance.toLocaleString("en-IN"))}
        </p>
        <p className="text-xs text-muted-foreground font-semibold">{t("coins.cardHint")}</p>
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
    </button>
  );
}
