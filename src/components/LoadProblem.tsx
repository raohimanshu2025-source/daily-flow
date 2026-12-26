import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, RefreshCw } from "lucide-react";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { loadProblem } from "@/lib/load-problem";

/**
 * "The internet is not working. Your records are safe." + Try again.
 * Shown on any signed-in screen (from MobileLayout) when the person's entries could not be loaded
 * and there is nothing older to show, so an outage never looks like lost records.
 */
export default function LoadProblem() {
  useLanguage();
  const qc = useQueryClient();
  const [trying, setTrying] = useState<"net" | "server" | null>(null);
  const problem = useSyncExternalStore(
    (cb) => qc.getQueryCache().subscribe(() => queueMicrotask(cb)),
    () => loadProblem(qc.getQueryCache().getAll().filter((q) => q.isActive())),
  );
  const show = trying ?? problem; // stay in place while trying again, instead of jumping
  if (!show) return null;

  const retry = async () => {
    setTrying(show);
    try {
      await qc.refetchQueries({ type: "active", predicate: (q) => q.state.data === undefined });
    } finally {
      setTrying(null);
    }
  };

  return (
    <div role="status" className="mx-5 mt-5 bg-card rounded-2xl p-4 shadow-card border border-warning/40">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-warning/10 flex items-center justify-center shrink-0">
          <CloudOff className="h-5 w-5 text-warning" />
        </div>
        <div className="min-w-0">
          <p className="font-black text-foreground text-sm">{t(show === "net" ? "load.net" : "load.server")}</p>
          <p className="text-sm text-muted-foreground">{t(show === "net" ? "load.netSafe" : "load.serverSafe")}</p>
        </div>
      </div>
      <button onClick={retry} disabled={!!trying}
        className="mt-3 w-full min-h-11 rounded-xl gradient-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60">
        <RefreshCw className={`h-4 w-4 ${trying ? "animate-spin" : ""}`} /> {t("load.retry")}
      </button>
    </div>
  );
}
