import { useState } from "react";
import MobileLayout from "@/components/MobileLayout";
import { Award, Download, TrendingUp, Shield, Clock, PiggyBank, Loader2, Share2, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useProfile, useIncomeLogs, useSavingsGoals, useLoans, useExpenses } from "@/hooks/use-cloud-data";
import { toast } from "sonner";

export default function CreditExport() {
  useLanguage();
  const [exporting, setExporting] = useState(false);
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { data: income = [], isSuccess: a } = useIncomeLogs();
  const { data: savings = [], isSuccess: b } = useSavingsGoals();
  const { data: loans = [], isSuccess: c } = useLoans();
  const { data: expenses = [], isSuccess: d } = useExpenses();
  const loaded = a && b && c && d && !!profile; // never a report from records that did not load

  const score = profile?.credit_score || 300;
  const daysActive = new Set(income.map((i: any) => i.date?.slice(0, 10))).size;
  const totalSaved = savings.reduce((s: number, g: any) => s + (g.current_amount || 0), 0);
  const loansRepaid = loans.filter((l: any) => l.status === 'repaid' || l.status === 'closed').length;

  const scoreColor = score >= 700 ? 'text-success' : score >= 500 ? 'text-warning' : 'text-destructive';
  // English label/factors go into the PDF (its font cannot draw Hindi); the screen shows translated ones.
  const scoreLabel = score >= 800 ? 'Excellent' : score >= 700 ? 'Good' : score >= 600 ? 'Fair' : score >= 500 ? 'Poor' : 'Building';
  const scoreLabelShown = t(score >= 800 ? 'score.band.excellent' : score >= 700 ? 'score.band.good' : score >= 600 ? 'score.band.fair' : score >= 500 ? 'score.band.poor' : 'cex.building');

  const factors = [
    { icon: TrendingUp, label: "Income Consistency", value: `${daysActive} days logged`, score: Math.min(daysActive * 5, 100) },
    { icon: PiggyBank, label: "Savings Behavior", value: `₹${totalSaved.toLocaleString("en-IN")} saved`, score: Math.min(Math.floor(totalSaved / 100), 100) },
    { icon: Clock, label: "Repayment History", value: `${loansRepaid} loans repaid`, score: loansRepaid > 0 ? 80 : 20 },
    { icon: Shield, label: "App Activity", value: `${daysActive + savings.length} actions`, score: Math.min((daysActive + savings.length) * 3, 100) },
  ];
  const factorsShown = [
    { label: t("cex.f.income"), value: t("cex.f.incomeVal").replace("{n}", String(daysActive)) },
    { label: t("cex.f.savings"), value: t("cex.f.savingsVal").replace("{amt}", totalSaved.toLocaleString("en-IN")) },
    { label: t("cex.f.repay"), value: t("cex.f.repayVal").replace("{n}", String(loansRepaid)) },
    { label: t("cex.f.activity"), value: t("cex.f.activityVal").replace("{n}", String(daysActive + savings.length)) },
  ];

  const handleExport = async (share: boolean) => {
    if (!loaded) { toast.error(t("load.notSaved")); return; }
    setExporting(true);
    try {
      const blob = await (await import("@/lib/credit-report")).generateCreditReport({
        profile, income, savings, loans, expenses, score, scoreLabel, factors,
      });
      const filename = `RozanaPay_Credit_Report_${new Date().toISOString().slice(0, 10)}.pdf`;
      if (share && navigator.canShare) {
        const file = new File([blob], filename, { type: 'application/pdf' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: t('cex.shareTitle') });
          setExporting(false);
          return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      toast.success(t("cex.reportDone"));
    } catch (e) {
      console.error(e);
      toast.error(t("cex.reportFail"));
    }
    setExporting(false);
  };

  return (
    <MobileLayout>
      <div className="px-5 pt-6">
        <h1 className="text-xl font-bold text-foreground mb-1">{t("cex.title")}</h1>
        <p className="text-sm text-muted-foreground mb-5">{t("cex.subtitle")}</p>

        {/* Score Card */}
        <div className="bg-card rounded-2xl p-6 shadow-elevated text-center mb-6">
          <Award className="h-10 w-10 mx-auto mb-3 text-primary" />
          <p className="text-sm text-muted-foreground mb-1">{t("cex.scoreName")}</p>
          <h2 className={`text-5xl font-bold ${scoreColor}`}>{loaded ? score : "…"}</h2>
          <p className={`text-sm font-semibold ${scoreColor} mt-1`}>{loaded ? scoreLabelShown : "\u00a0"}</p>
          <div className="w-full h-3 rounded-full bg-muted mt-4">
            <div
              className="h-full rounded-full gradient-accent transition-all"
              style={{ width: `${loaded ? (score / 900) * 100 : 0}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground mt-1">
            <span>300</span>
            <span>900</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">{t("cex.scoreNote")}</p>
        </div>

        {/* Score Factors */}
        <div className="mb-6">
          <h3 className="font-semibold text-foreground mb-3">{t("cex.factors")}</h3>
          <div className="space-y-3">
            {factors.map((f, i) => (
              <div key={i} className="bg-card rounded-xl p-4 shadow-card">
                <div className="flex items-center gap-3 mb-2">
                  <f.icon className="h-5 w-5 text-primary" />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">{factorsShown[i].label}</p>
                      <span className="text-xs text-muted-foreground">{loaded ? `${f.score}/100` : "…"}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{loaded ? factorsShown[i].value : "…"}</p>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full gradient-primary transition-all" style={{ width: `${loaded ? f.score : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Export */}
        <button
          onClick={() => handleExport(false)}
          disabled={exporting}
          className="w-full py-3.5 rounded-xl gradient-primary text-primary-foreground font-semibold flex items-center justify-center gap-2 shadow-elevated mb-3 disabled:opacity-50"
        >
          {exporting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
          {exporting ? t("cex.generating") : t("cex.downloadPdf")}
        </button>
        <button
          onClick={() => handleExport(true)}
          disabled={exporting}
          className="w-full py-3 rounded-xl bg-muted text-foreground font-semibold flex items-center justify-center gap-2 mb-4 disabled:opacity-50"
        >
          <Share2 className="h-4 w-4" />
          {t("cex.share")}
        </button>
        <p className="text-xs text-center text-muted-foreground mb-6">
          {t("cex.shareHint")}
        </p>

        {/* Download or delete my data: on the My account screen */}
        <button
          onClick={() => navigate("/account")}
          className="w-full min-h-11 mb-8 rounded-xl bg-card shadow-card px-4 py-3 text-sm font-bold text-foreground flex items-center justify-between"
        >
          {t("acc.manage")} <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>
    </MobileLayout>
  );
}
