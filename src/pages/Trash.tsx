import { useNavigate } from "react-router-dom";
import { ArrowLeft, RotateCcw, Trash2, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";
import MobileLayout from "@/components/MobileLayout";
import { t, dateLocale } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useTrash, useRestoreEntry } from "@/hooks/use-cloud-data";
import { sourceLabel } from "@/lib/sources";
import { entryLine } from "@/components/TrashEntrySheet";

/** Trash: entries the user removed, kept 30 days, restorable. Only the owner can see it. */
export default function Trash() {
  useLanguage();
  const navigate = useNavigate();
  const { data: rows = [], isLoading, isError } = useTrash();
  const restore = useRestoreEntry();

  const doRestore = async (id: string) => {
    try {
      const res = await restore.mutateAsync(id);
      if (res.status === "restored") toast.success(t("trash.restored"));
      else toast.info(t("trash.gone"));
    } catch {
      toast.error(t("trash.failed"));
    }
  };

  return (
    <MobileLayout>
      <div className="px-5 pt-6 pb-6">
        <div className="flex items-center gap-3 mb-2">
          <button onClick={() => navigate(-1)} aria-label={t("legal.back")} className="w-11 h-11 rounded-full bg-muted flex items-center justify-center">
            <ArrowLeft className="h-4 w-4 text-foreground" />
          </button>
          <h1 className="text-xl font-bold text-foreground">{t("trash.screen")}</h1>
        </div>
        <p className="text-xs text-muted-foreground mb-5">{t("trash.intro")}</p>

        {isLoading && <p className="text-sm text-muted-foreground animate-pulse">{t("trash.loading")}</p>}
        {isError && <p className="text-sm text-destructive">{t("trash.failed")}</p>}
        {!isLoading && !isError && rows.length === 0 && (
          <div className="text-center py-12">
            <Trash2 className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
            <p className="text-sm text-muted-foreground">{t("trash.empty")}</p>
          </div>
        )}

        <div className="space-y-2">
          {rows.map((r) => {
            const Icon = r.kind === "income" ? TrendingUp : TrendingDown;
            const until = new Date(r.purge_after).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
            return (
              <div key={r.id} className="flex items-center gap-3 bg-card rounded-xl p-3 shadow-card">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${r.kind === "income" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{entryLine(r.kind, r.entry, sourceLabel)}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(r.kind === "income" ? "trash.kindIncome" : "trash.kindExpense")} · {t("trash.until").replace("{date}", until)}
                  </p>
                </div>
                <button onClick={() => doRestore(r.id)} disabled={restore.isPending}
                  className="flex items-center gap-1 px-3 py-2 rounded-full border-2 border-success bg-success/10 text-foreground text-xs font-bold shrink-0 disabled:opacity-50 active:scale-[0.97] transition-transform">
                  <RotateCcw className="h-3.5 w-3.5" /> {t("trash.restore")}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </MobileLayout>
  );
}
