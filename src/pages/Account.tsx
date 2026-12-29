import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Eraser, FileJson, Loader2, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import MobileLayout from "@/components/MobileLayout";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { t } from "@/lib/i18n";
import { outbox } from "@/lib/outbox";
import { track } from "@/lib/track";
import { useLanguage } from "@/hooks/use-language";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-cloud-data";
import { supabase } from "@/integrations/supabase/client";

/** My account: download my data, delete all my records, or delete the whole account. */
export default function Account() {
  useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const [exportingData, setExportingData] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearSure, setClearSure] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);

  // DPDP Act 2023 §11: users have the right to receive all personal data
  // held about them in a portable machine-readable format.
  const handleDataExport = async () => {
    if (!user) return;
    setExportingData(true);
    try {
      const tables = [
        'profiles','income_logs','expenses','savings_goals','loans','loan_ledger',
        'transactions','bnpl_orders','bill_payments','gold_investments','group_savings',
        'insurance_policies','notifications','rewards','upi_mandates','credit_score_history','app_events','trash','coin_ledger','support_tickets',
      ] as const;
      const bundle: Record<string, unknown> = {
        exported_at: new Date().toISOString(),
        user_id: user.id,
        email: user.email ?? null,
        notice: 'Personal data export under DPDP Act 2023.',
      };
      for (const t of tables) {
        // Filter to the signed-in user: admins can read other users' rows, and
        // a personal export must never include anyone else's data.
        const { data, error } = await supabase.from(t as any).select('*').eq('user_id', user.id);
        bundle[t] = error ? { error: error.message } : data;
      }
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RozanaPay_MyData_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t('cex.dataDone'));
    } catch (e) {
      console.error(e);
      toast.error(t('cex.dataFail'));
    }
    setExportingData(false);
  };

  // All records at once, account kept. The server does it in one step: everything or nothing.
  const handleClearRecords = async () => {
    if (!user || !clearSure) return;
    setClearing(true);
    try {
      const { data, error } = await supabase.rpc("clear_my_records" as any);
      if (error || !(data as any)?.ok) throw error ?? new Error("clear failed");
      // Entries still waiting on this phone must not come back later.
      outbox.forUser(user.id).forEach((e) => outbox.remove(e.id));
      await queryClient.invalidateQueries();
      track("records_cleared");
      setClearOpen(false);
      toast.success(t("acc.clearDone"));
    } catch (e) {
      console.error(e);
      toast.error(t("acc.clearFailed"));
    }
    setClearing(false);
  };

  // DPDP Act 2023 §12: right to erasure. The server keeps only records the law
  // requires (loans that moved money, the loan ledger, the audit log).
  const handleDeleteAccount = async () => {
    if (deleteText.trim().toUpperCase() !== "DELETE") return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } });
      if (error) {
        let code = "";
        try { code = (await (error as any).context?.json())?.error ?? ""; } catch { /* ignore */ }
        toast.error(code === "OUTSTANDING_LOAN" ? t("delete.owed") : t("delete.failed"));
        setDeleting(false);
        return;
      }
      if (!data?.ok) throw new Error("delete failed");
      try { localStorage.clear(); } catch { /* ignore */ }
      await signOut().catch(() => {});
      toast.success(t("delete.done"));
      navigate("/", { replace: true });
    } catch (e) {
      console.error(e);
      toast.error(t("delete.failed"));
      setDeleting(false);
    }
  };

  const box = "bg-card rounded-2xl p-4 shadow-card mb-4";
  return (
    <MobileLayout>
      <div className="px-5 pt-6">
        <h1 className="text-xl font-bold text-foreground mb-4">{t("acc.title")}</h1>

        <div className={`${box} flex items-center gap-3`}>
          <div className="w-12 h-12 rounded-2xl gradient-hero flex items-center justify-center shrink-0">
            <span className="text-white font-black text-base">{profile?.name?.charAt(0) || "R"}</span>
          </div>
          <div className="min-w-0">
            <p className="font-black text-foreground truncate">{profile?.name || "\u00a0"}</p>
            <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
          </div>
        </div>

        <div className={box}>
          <h2 className="text-sm font-black text-foreground mb-1">{t("cex.dataTitle")}</h2>
          <p className="text-xs text-muted-foreground mb-3">{t("cex.dataDesc")}</p>
          <button
            onClick={handleDataExport}
            disabled={exportingData}
            className="w-full py-3 rounded-xl bg-secondary text-secondary-foreground font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {exportingData ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileJson className="h-4 w-4" />}
            {exportingData ? t("cex.preparing") : t("cex.dataDownload")}
          </button>
        </div>

        <div className={box}>
          <h2 className="text-sm font-black text-foreground mb-1">{t("acc.clearTitle")}</h2>
          <p className="text-xs text-muted-foreground mb-3">{t("acc.clearDesc")}</p>
          <button
            onClick={() => { setClearSure(false); setClearOpen(true); }}
            className="w-full py-3 rounded-xl border-2 border-destructive/30 text-destructive font-semibold flex items-center justify-center gap-2 hover:bg-destructive/5 transition-colors"
          >
            <Eraser className="h-4 w-4" /> {t("acc.clearTitle")}
          </button>
        </div>

        <div className={box}>
          <h2 className="text-sm font-black text-foreground mb-1">{t("delete.title")}</h2>
          <p className="text-xs text-muted-foreground mb-3">{t("delete.desc")}</p>
          <button
            onClick={() => { setDeleteText(""); setDeleteOpen(true); }}
            className="w-full py-3 rounded-xl border-2 border-destructive/30 text-destructive font-semibold flex items-center justify-center gap-2 hover:bg-destructive/5 transition-colors"
          >
            <Trash2 className="h-4 w-4" /> {t("delete.title")}
          </button>
        </div>

        <button
          onClick={() => void signOut()}
          className="w-full py-3 rounded-xl bg-muted text-foreground font-semibold flex items-center justify-center gap-2 mb-2"
        >
          <LogOut className="h-4 w-4" /> {t("acc.signOut")}
        </button>
        <p className="text-[11px] text-center text-muted-foreground">
          <button onClick={() => navigate("/privacy")} className="text-primary font-semibold py-2.5 px-1">{t("legal.privacy")}</button>
          {" • "}
          <button onClick={() => navigate("/terms")} className="text-primary font-semibold py-2.5 px-1">{t("legal.terms")}</button>
        </p>

        <AlertDialog open={clearOpen} onOpenChange={(o) => !clearing && setClearOpen(o)}>
          <AlertDialogContent className="rounded-2xl max-w-sm">
            <AlertDialogHeader>
              <AlertDialogTitle>{t("acc.clearConfirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("acc.clearConfirmBody")}</AlertDialogDescription>
            </AlertDialogHeader>
            <label className="flex items-center gap-3 min-h-11 text-sm font-bold text-foreground">
              <input type="checkbox" checked={clearSure} disabled={clearing} onChange={(e) => setClearSure(e.target.checked)}
                className="h-6 w-6 shrink-0 accent-[hsl(var(--destructive))]" />
              {t("acc.clearSure")}
            </label>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={clearing}>{t("delete.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => { e.preventDefault(); void handleClearRecords(); }}
                disabled={clearing || !clearSure}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {clearing ? t("delete.working") : t("acc.clearConfirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={deleteOpen} onOpenChange={(o) => !deleting && setDeleteOpen(o)}>
          <AlertDialogContent className="rounded-2xl max-w-sm">
            <AlertDialogHeader>
              <AlertDialogTitle>{t("delete.confirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("delete.confirmBody")}</AlertDialogDescription>
            </AlertDialogHeader>
            <label className="text-xs font-semibold text-foreground" htmlFor="delete-confirm">{t("delete.typeToConfirm")}</label>
            <input
              id="delete-confirm"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              autoComplete="off"
              className="w-full px-4 py-3 rounded-xl border-2 border-border bg-background text-foreground font-bold tracking-widest focus:outline-none focus:border-destructive"
              placeholder="DELETE"
              disabled={deleting}
            />
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>{t("delete.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => { e.preventDefault(); handleDeleteAccount(); }}
                disabled={deleting || deleteText.trim().toUpperCase() !== "DELETE"}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? t("delete.working") : t("delete.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </MobileLayout>
  );
}
