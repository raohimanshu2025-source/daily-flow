import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { t, dateLocale } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useCloseOnBack } from "@/lib/back-stack";
import { useTrashEntry, useRestoreEntry } from "@/hooks/use-cloud-data";

// "⋮" on an income or expense row → confirm sheet → entry moves to Trash (30 days, restorable).
// No swipe-to-delete, so nothing is removed by accident.
export default function TrashEntryButton({ kind, id, pending, label }: {
  kind: "income" | "expense"; id: string; pending?: boolean; label: string;
}) {
  useLanguage();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useCloseOnBack(open, () => setOpen(false));
  const trash = useTrashEntry();
  const restore = useRestoreEntry();

  const confirm = async () => {
    try {
      const res = await trash.mutateAsync({ kind, id, pending });
      setOpen(false);
      if (res.status === "cancelled") { toast.success(t("trash.cancelled")); return; }
      const trashId = (res as any).trash_id as string | undefined;
      toast.success(t("trash.moved"), {
        action: trashId ? { label: t("trash.undo"), onClick: () => restore.mutate(trashId) } : { label: t("trash.open"), onClick: () => navigate("/trash") },
      });
    } catch (e: any) {
      toast.error(String(e?.message || "").includes("NOT_FOUND") ? t("trash.notFound") : t("trash.failed"));
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={t("trash.menu")}
        className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-muted-foreground active:bg-muted shrink-0">
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="fixed inset-0 bg-foreground/50 z-[60] flex items-end" onClick={() => setOpen(false)}>
          <div className="bg-card w-full max-w-md mx-auto rounded-t-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-xl bg-destructive/10 flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5 text-destructive" />
              </div>
              <h2 className="text-lg font-bold text-foreground">{pending ? t("trash.cancelTitle") : t("trash.title")}</h2>
            </div>
            <p className="text-sm font-semibold text-foreground mb-2">{label}</p>
            {!pending && (
              <>
                <p className="text-xs text-muted-foreground">{t("trash.note1")}</p>
                <p className="text-xs text-muted-foreground mb-5">{t("trash.note2")}</p>
              </>
            )}
            {pending && <p className="text-xs text-muted-foreground mb-5">{t("trash.pendingNote")}</p>}
            <button onClick={confirm} disabled={trash.isPending}
              className="w-full py-3.5 rounded-xl bg-destructive/10 border-2 border-destructive text-foreground font-bold mb-2 disabled:opacity-50 active:scale-[0.98] transition-transform">
              {trash.isPending ? t("trash.working") : t("trash.yes")}
            </button>
            <button onClick={() => setOpen(false)} className="w-full py-3.5 rounded-xl bg-muted text-foreground font-semibold active:scale-[0.98] transition-transform">
              {t("trash.keep")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** One-line description of an entry, for the sheet and the Trash list. */
export function entryLine(kind: "income" | "expense", e: any, sourceLabel: (s: string) => string): string {
  const day = new Date(e.date).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
  const what = kind === "income"
    ? `${sourceLabel(e.source)}${e.platform ? ` · ${e.platform}` : ""}`
    : `${e.note || t(`expense.${e.category}`)}`;
  return `₹${Number(e.amount).toLocaleString("en-IN")} · ${what} · ${day}`;
}
