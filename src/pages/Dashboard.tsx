import { useNavigate } from "react-router-dom";
import { scoreStatus } from "@/lib/score-ready";
import { localDayKey } from "@/lib/dates";
import { txLabel } from "@/lib/tx-label";
import { dateLocale } from "@/lib/i18n";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useProfile, useIncomeLogs, useSavingsGoals, useLoans, useTransactions, useNotifications, useExpenses } from "@/hooks/use-cloud-data";
import MobileLayout from "@/components/MobileLayout";
import { Plus, PiggyBank, CreditCard, ArrowUpRight, ArrowDownLeft, TrendingUp, Bell, Coins, Shield, Gift, LayoutGrid, Moon, Sun, Minus, LogOut, ChevronRight, Wallet, Zap, Mic, Landmark, Award, GraduationCap, MessageCircleQuestion } from "lucide-react";
import { useEffect, useState } from "react";
import { useSafeToSpend } from "@/hooks/use-safe-to-spend";
import { FEATURES } from "@/lib/features";
import { LESSONS, readDone } from "@/lib/skills";
import VoiceLogSheet from "@/components/VoiceLogSheet";
import AskSheet from "@/components/AskSheet";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { useTheme } from "@/hooks/use-theme";
import logo from "@/assets/rozanapay-logo.png";
import FloatingMicCard from "@/components/FloatingMicCard";
import ReminderCard from "@/components/ReminderCard";
import StreakCard from "@/components/StreakCard";
import EShramCard from "@/components/EShramCard";
import CoinsCard from "@/components/CoinsCard";
import FirstStepsCard from "@/components/FirstStepsCard";
import { preloadMainTabs } from "@/lib/preload";

const stagger = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const fadeUp = { hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 120 } } };

export default function Dashboard() {
  const navigate = useNavigate();
  const { lang, toggle: toggleLang } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const { signOut } = useAuth();

  const { data: profile, isFetching: profileFetching } = useProfile();
  // New users who signed up by email skip profile setup (they go through email verification
  // first). Send anyone without a name there once, so the app knows who they are.
  useEffect(() => {
    // Only decide on fresh data, never on a cached copy that is being refreshed.
    if (profile && !profileFetching && !profile.name?.trim()) navigate("/onboarding/profile", { replace: true });
  }, [profile, profileFetching, navigate]);
  const { data: incomes = [], isSuccess: incomesLoaded } = useIncomeLogs();
  useEffect(() => { preloadMainTabs(); }, []);
  const { data: savings = [], isSuccess: savingsLoaded } = useSavingsGoals();
  const { data: loans = [], isSuccess: loansLoaded } = useLoans();
  const { data: transactions = [], isSuccess: txnsLoaded } = useTransactions();
  const { data: notifications = [] } = useNotifications();
  const { data: expensesAll = [], isSuccess: expensesLoaded } = useExpenses();

  const todayStr = localDayKey();
  const todayIncome = incomes.filter(i => localDayKey(i.date) === todayStr).reduce((s, i) => s + i.amount, 0);
  const totalSavings = savings.reduce((s, g) => s + g.current_amount, 0);
  // Loans that have paid out and still count as owed (pending applications are not active loans).
  const activeLoans = loans.filter(l => ['disbursed', 'active', 'overdue'].includes(l.status || ''));
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const { data: safe } = useSafeToSpend();
  const lessonsDone = readDone().length;
  const totalIncome = incomes.reduce((s, i) => s + i.amount, 0);
  const totalLoanBorrowed = loans.filter(l => ['disbursed', 'active', 'overdue', 'repaid', 'closed'].includes(l.status || '')).reduce((s, l) => s + l.amount, 0);
  const totalLoanRepaid = loans.reduce((s, l) => s + l.repaid_amount, 0);
  // A personal record, not money held by RozanaPay: income logged, minus expenses and savings,
  // adjusted for loans (none while lending is off).
  const totalExpenses = expensesAll.reduce((s, e) => s + e.amount, 0);
  const balance = totalIncome - totalExpenses - totalSavings - totalLoanRepaid + totalLoanBorrowed;
  const unreadNotifs = notifications.filter(n => !n.read).length;
  // Never show ₹0 or "User" before the real data has arrived: show grey placeholders instead.
  const moneyLoading = !(incomesLoaded && savingsLoaded && expensesLoaded && loansLoaded);
  const Placeholder = ({ w }: { w: string }) => <span className={`inline-block align-middle rounded-lg bg-white/25 animate-pulse ${w}`} aria-label="…" />;
  const creditScore = profile?.credit_score || 300;
  // No score before 3 days of income: show progress, not "300 · very poor" with nothing behind it.
  const scoreState = scoreStatus(incomes);
  const scoreLoading = !incomesLoaded || !profile;
  const scoreReady = !scoreLoading && scoreState.ready;
  const creditPercent = scoreLoading ? 0 : scoreReady ? (creditScore / 900) * 100 : (scoreState.days / scoreState.need) * 100;

  const quickActions = [
    { icon: Plus, label: t('dash.addIncome'), emoji: "💰", bg: "gradient-primary", shadow: "shadow-glow", path: "/income?add=1" },
    { icon: PiggyBank, label: t('dash.saveMoney'), emoji: "🐷", bg: "gradient-success", shadow: "shadow-glow-success", path: "/savings" },
    { icon: Minus, label: t('expense.addExpense'), emoji: "💸", bg: "gradient-warm", shadow: "shadow-glow-secondary", path: "/expenses?add=1" },
    FEATURES.lending
      ? { icon: CreditCard, label: t('dash.getLoan'), emoji: "⚡", bg: "gradient-cool", shadow: "", path: "/loans" }
      : { icon: TrendingUp, label: t('svc.credit'), emoji: "📈", bg: "gradient-cool", shadow: "", path: "/loans" },
  ];

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return lang === 'hi' ? 'सुप्रभात' : 'Good morning';
    if (hour < 17) return lang === 'hi' ? 'नमस्कार' : 'Good afternoon';
    return lang === 'hi' ? 'शुभ संध्या' : 'Good evening';
  };

  return (
    <MobileLayout>
      <motion.div className="px-5 pt-6" variants={stagger} initial="hidden" animate="show">
        {/* Header */}
        <motion.div variants={fadeUp} className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <motion.button
              onClick={() => navigate("/account")}
              aria-label={t("acc.title")}
              className="w-12 h-12 shrink-0 rounded-2xl gradient-hero flex items-center justify-center shadow-glow"
              whileTap={{ scale: 0.9 }}
            >
              <span className="text-white font-black text-base">
                {profile?.name?.charAt(0) || "R"}
              </span>
            </motion.button>
            <div>
              <p className="text-xs text-muted-foreground font-medium">{greeting()} 👋</p>
              <p className="font-black text-foreground text-lg">{profile ? (profile.name || "User") : <span className="inline-block h-5 w-24 rounded-md bg-muted animate-pulse align-middle" aria-label="…" />}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={toggleLang} aria-label={t("a11y.lang")} className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center hover:bg-primary/10 transition-colors">
              <span className="text-xs font-extrabold text-foreground">{lang === 'en' ? 'हि' : 'En'}</span>
            </button>
            <button onClick={toggleTheme} aria-label={t("a11y.theme")} className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center hover:bg-primary/10 transition-colors">
              {theme === 'light' ? <Moon className="h-4 w-4 text-muted-foreground" /> : <Sun className="h-4 w-4 text-accent" />}
            </button>
            <button onClick={() => navigate('/notifications')} aria-label={t("a11y.notifications")} className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center relative hover:bg-primary/10 transition-colors">
              <Bell className="h-4 w-4 text-muted-foreground" />
              {unreadNotifs > 0 && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-0.5 -right-0.5 w-4.5 h-4.5 rounded-full bg-secondary flex items-center justify-center border-2 border-background">
                  <span className="text-[8px] font-black text-secondary-foreground">{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>
                </motion.div>
              )}
            </button>
            <button onClick={signOut} aria-label={t("acc.signOut")} className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center hover:bg-destructive/10 transition-colors">
              <LogOut className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        </motion.div>

        {/* Balance Card - Bold Gradient */}
        <motion.div variants={fadeUp}
          className="relative gradient-hero animated-gradient rounded-3xl p-6 mb-5 shadow-elevated overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-44 h-44 bg-white/8 rounded-full -translate-y-1/2 translate-x-1/4 animate-spin-slow" />
          <div className="absolute bottom-0 left-0 w-36 h-36 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/4" />
          <div className="absolute top-4 right-5 text-2xl animate-bounce-gentle">💎</div>
          <div className="absolute inset-0 shimmer pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-2">
              <Wallet className="h-4 w-4 text-white/60" />
              <p className="text-white/60 text-xs font-bold uppercase tracking-wider">{t('dash.balance')}</p>
            </div>
            <h2 className="text-4xl font-black text-white mb-5 tracking-tight">
              {moneyLoading ? <Placeholder w="h-9 w-40" /> : `₹${balance.toLocaleString("en-IN")}`}
            </h2>
            <div className="flex gap-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                  <ArrowDownLeft className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs text-white/50 font-semibold">{t('dash.todayIncome')}</p>
                  <p className="text-sm font-extrabold text-white">{moneyLoading ? <Placeholder w="h-4 w-12" /> : `₹${todayIncome.toLocaleString("en-IN")}`}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                  <ArrowUpRight className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-xs text-white/50 font-semibold">{t('dash.totalSavings')}</p>
                  <p className="text-sm font-extrabold text-white">{moneyLoading ? <Placeholder w="h-4 w-12" /> : `₹${totalSavings.toLocaleString("en-IN")}`}</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Quick Actions */}
        <motion.div variants={fadeUp} className="grid grid-cols-4 gap-3 mb-5">
          {quickActions.map((action, i) => (
            <motion.button
              key={action.label}
              onClick={() => navigate(action.path)}
              className="flex flex-col items-center gap-2"
              whileTap={{ scale: 0.85 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.05 }}
            >
              <div className={`w-14 h-14 rounded-2xl ${action.bg} flex items-center justify-center ${action.shadow} relative`}>
                <action.icon className="h-5 w-5 text-white" />
                <span className="absolute -top-1 -right-1 text-sm">{action.emoji}</span>
              </div>
              <span className="text-xs font-bold text-foreground text-center leading-tight">{action.label}</span>
            </motion.button>
          ))}
        </motion.div>

        {/* Voice logging */}
        <motion.button
          variants={fadeUp}
          whileTap={{ scale: 0.97 }}
          onClick={() => setVoiceOpen(true)}
          className="w-full mb-5 flex items-center gap-3 bg-card rounded-2xl p-3.5 shadow-card border border-primary/20 text-left"
        >
          <div className="w-11 h-11 rounded-xl gradient-hero flex items-center justify-center shadow-glow shrink-0">
            <Mic className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-foreground">{t('voice.cta')}</p>
            <p className="text-[11px] text-muted-foreground truncate">{t('voice.ctaHint')}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto shrink-0" />
        </motion.button>
        <FloatingMicCard variant="tip" />
        <VoiceLogSheet open={voiceOpen} onClose={() => setVoiceOpen(false)} />

        {/* Ask about my money (answers added up from the person's own entries) */}
        <motion.button
          variants={fadeUp}
          whileTap={{ scale: 0.97 }}
          onClick={() => setAskOpen(true)}
          className="w-full mb-5 flex items-center gap-3 bg-card rounded-2xl p-3.5 shadow-card border border-primary/20 text-left"
        >
          <div className="w-11 h-11 rounded-xl gradient-primary flex items-center justify-center shadow-glow shrink-0">
            <MessageCircleQuestion className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-foreground">{t('ask.cta')}</p>
            <p className="text-[11px] text-muted-foreground truncate">{t('ask.ctaHint')}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto shrink-0" />
        </motion.button>
        <AskSheet open={askOpen} onClose={() => setAskOpen(false)} />

        {/* Safe to spend (income forecast) */}
        {safe && (
          <motion.button
            variants={fadeUp}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate("/safe-to-spend")}
            className="w-full mb-5 flex items-center gap-3 bg-card rounded-2xl p-3.5 shadow-card border border-success/20 text-left"
          >
            <div className="w-11 h-11 rounded-xl gradient-success flex items-center justify-center shadow-glow shrink-0">
              <Wallet className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              {safe.ready ? (
                <>
                  <p className="text-[11px] text-muted-foreground font-semibold">{t('sts.dashLabel')}</p>
                  <p className={`text-lg font-black leading-tight ${safe.spare < 0 ? "text-destructive" : "text-success"}`}>
                    ₹{safe.perDay.toLocaleString("en-IN")}
                    {safe.spare < 0 && <span className="text-xs font-bold ml-2">{t('sts.tight')}</span>}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-foreground">{t('sts.title')}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {(safe as { daysNeeded: number }).daysNeeded > 0 ? t('sts.dashLocked').replace('{n}', String((safe as { daysNeeded: number }).daysNeeded)) : t('sts.dashLockedLogs')}
                  </p>
                </>
              )}
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto shrink-0" />
          </motion.button>
        )}

        {/* Stats Row - Credit Score + Active Loans */}
        <motion.div variants={fadeUp} className="grid grid-cols-2 gap-3 mb-5">
          {/* Credit Score with ring */}
          <div className="bg-card rounded-2xl p-4 shadow-card border border-border/50 relative overflow-hidden">
            <div className="absolute -top-2 -right-2 text-3xl opacity-10">📊</div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg gradient-success flex items-center justify-center">
                <TrendingUp className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-bold">{t('dash.creditScore')}</span>
            </div>
            {/* SVG Ring */}
            <div className="flex items-center gap-3">
              <div className="relative w-14 h-14">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="24" fill="none" stroke="hsl(var(--muted))" strokeWidth="5" />
                  <motion.circle
                    cx="28" cy="28" r="24" fill="none"
                    stroke="url(#creditGrad)" strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={`${creditPercent * 1.508} 150.8`}
                    initial={{ strokeDasharray: "0 150.8" }}
                    animate={{ strokeDasharray: `${creditPercent * 1.508} 150.8` }}
                    transition={{ delay: 0.5, duration: 1.2, ease: "easeOut" }}
                  />
                  <defs>
                    <linearGradient id="creditGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="hsl(152 69% 45%)" />
                      <stop offset="100%" stopColor="hsl(187 92% 46%)" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xs font-black text-foreground">{scoreLoading ? '…' : scoreReady ? creditScore : `${scoreState.days}/${scoreState.need}`}</span>
                </div>
              </div>
              {scoreLoading ? (
              <div />
              ) : scoreReady ? (
              <div>
                <p className="text-xs text-muted-foreground font-semibold">{t('score.outOf900')}</p>
                {/* Same bands as the server scorecard (compute_credit_score) and the Credit Score page */}
                <p className={`text-xs font-bold ${creditScore >= 700 ? 'text-success' : creditScore >= 600 ? 'text-warning' : 'text-destructive'}`}>
                  {creditScore >= 700 ? '🟢' : creditScore >= 600 ? '🟡' : '🔴'}{' '}
                  {t(creditScore >= 800 ? 'score.band.excellent' : creditScore >= 700 ? 'score.band.good' : creditScore >= 600 ? 'score.band.fair' : creditScore >= 500 ? 'score.band.poor' : 'score.band.very_poor')}
                </p>
              </div>
              ) : (
              <div>
                <p className="text-xs text-muted-foreground font-semibold">{t('score.soonDays')}</p>
                <p className="text-xs font-bold text-foreground">{t('score.soonHint')}</p>
              </div>
              )}
            </div>
          </div>

          {FEATURES.lending ? (
          <>
          {/* Active Loans */}
          <div className="bg-card rounded-2xl p-4 shadow-card border border-border/50 relative overflow-hidden">
            <div className="absolute -top-2 -right-2 text-3xl opacity-10">💳</div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg gradient-primary flex items-center justify-center">
                <CreditCard className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-bold">{t('dash.activeLoans')}</span>
            </div>
            <p className="text-3xl font-black text-foreground">{activeLoans.length}</p>
            <p className="text-xs text-muted-foreground mt-1 font-semibold">
              ₹{activeLoans.reduce((s, l) => s + l.amount, 0).toLocaleString("en-IN")} total
            </p>
            {activeLoans.length > 0 && (
              <button onClick={() => navigate('/loans')} className="mt-2 text-xs text-primary font-bold flex items-center gap-0.5">
                View <ChevronRight className="h-3 w-3" />
              </button>
            )}
          </div>
          </>
          ) : (
          /* Learn & Grow progress (while loans are off) */
          <button onClick={() => navigate('/skills')} className="bg-card rounded-2xl p-4 shadow-card border border-border/50 relative overflow-hidden text-left">
            <div className="absolute -top-2 -right-2 text-3xl opacity-10">🎓</div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg gradient-primary flex items-center justify-center">
                <GraduationCap className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="text-[11px] text-muted-foreground font-bold">{t('sk.service')}</span>
            </div>
            <p className="text-3xl font-black text-foreground">{lessonsDone}/{LESSONS.length}</p>
            <p className="text-xs text-muted-foreground mt-1 font-semibold">{t('sk.lessonsShort')}</p>
            <span className="mt-2 text-xs text-primary font-bold flex items-center gap-0.5">
              {t('sk.open')} <ChevronRight className="h-3 w-3" />
            </span>
          </button>
          )}
        </motion.div>

        {/* First 3 steps for new users (ticks off from real entries) */}
        <motion.div variants={fadeUp}>
          <FirstStepsCard incomes={incomes.length} expenses={expensesAll.length} goals={savings.length}
            loaded={incomesLoaded && savingsLoaded && expensesLoaded} />
        </motion.div>

        {/* Daily reminder suggestion (Android app only) */}
        <motion.div variants={fadeUp}><ReminderCard variant="tip" /></motion.div>

        {/* Logging streak (habit nudge, count only) */}
        <motion.div variants={fadeUp}><StreakCard dates={incomes.map(i => i.date)} /></motion.div>

        {/* RozanaPay Coins (points for habits, no cash value) */}
        <motion.div variants={fadeUp}><CoinsCard /></motion.div>

        {/* e-Shram card guide (gig-worker ID under the Code on Social Security) */}
        <motion.div variants={fadeUp}><EShramCard age={(profile as any)?.age} /></motion.div>

        {/* Services Carousel */}
        <motion.div variants={fadeUp} className="mb-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-black text-foreground">{t('dash.exploreServices')}</h3>
            <button onClick={() => navigate("/services")} className="text-xs text-primary font-bold flex items-center gap-0.5 py-2.5 -my-2.5 pl-3 -mr-1">
              {t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {/* All five fit in one row: a sideways row cannot be scrolled with a mouse */}
          <div className="grid grid-cols-5 gap-2">
            {[
              { icon: Wallet, label: t('sts.service'), path: "/safe-to-spend", bg: "gradient-success", emoji: "💵" },
              { icon: Landmark, label: t('ben.service'), path: "/benefits", bg: "gradient-accent", emoji: "🏛️" },
              { icon: Award, label: t('svc.credit'), path: "/credit-export", bg: "gradient-secondary", emoji: "📈" },
              { icon: GraduationCap, label: t('sk.service'), path: "/skills", bg: "gradient-warm", emoji: "🎓" },
              { icon: LayoutGrid, label: t('nav.services'), path: "/services", bg: "gradient-primary", emoji: "📱" },
            ].map((s, i) => (
              <motion.button
                key={s.path}
                onClick={() => navigate(s.path)}
                className="flex flex-col items-center gap-1.5 min-w-0"
                whileTap={{ scale: 0.85 }}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 + i * 0.06 }}
              >
                <div className={`w-full max-w-14 aspect-square rounded-2xl ${s.bg} flex items-center justify-center shadow-card relative`}>
                  <s.icon className="h-6 w-6 text-white" />
                  <span className="absolute -top-1 -right-1 text-xs">{s.emoji}</span>
                </div>
                <span className="text-[11px] leading-tight font-bold text-foreground text-center">{s.label}</span>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Recent Transactions */}
        <motion.div variants={fadeUp} className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-black text-foreground">{t('dash.recentActivity')}</h3>
            <button onClick={() => navigate("/transactions")} className="text-xs text-primary font-bold flex items-center gap-0.5 py-2.5 -my-2.5 pl-3 -mr-1">
              {t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2">
            {!txnsLoaded ? (
              [0, 1].map((k) => <div key={k} className="h-[4.5rem] bg-card rounded-2xl border border-border/50 shadow-card animate-pulse" aria-label="…" />)
            ) : transactions.length === 0 ? (
              <div className="bg-card rounded-2xl p-8 text-center border border-border/50 shadow-card">
                <p className="text-4xl mb-3">📊</p>
                <p className="text-muted-foreground text-sm font-semibold">{t('common.noData')}</p>
                <motion.button
                  onClick={() => navigate('/income')}
                  className="mt-4 text-sm text-primary-foreground font-bold gradient-primary px-6 py-2.5 rounded-xl shadow-glow"
                  whileTap={{ scale: 0.95 }}
                >
                  {t('dash.addIncome')} 💰
                </motion.button>
              </div>
            ) : (
              transactions.slice(0, 5).map((txn, i) => (
                <motion.div
                  key={txn.id}
                  className="flex items-center gap-3 bg-card rounded-2xl p-3.5 shadow-card border border-border/50"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.04 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                    txn.type === 'income' ? 'gradient-success' : txn.type === 'savings' ? 'gradient-cool' : txn.type === 'expense' ? 'gradient-warm' : 'gradient-primary'
                  }`}>
                    {txn.type === 'income' ? <ArrowDownLeft className="h-5 w-5 text-white" /> :
                     txn.type === 'savings' ? <PiggyBank className="h-5 w-5 text-white" /> :
                     txn.type === 'expense' ? <ArrowUpRight className="h-5 w-5 text-white" /> :
                     <CreditCard className="h-5 w-5 text-white" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-foreground line-clamp-2 break-words">{txLabel(txn.description)}</p>
                    <p className="text-[11px] text-muted-foreground font-medium">
                      {new Date(txn.date).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <p className={`text-sm font-black ${txn.type === 'income' ? 'text-success' : txn.type === 'expense' ? 'text-destructive' : 'text-foreground'}`}>
                    {txn.type === 'income' ? '+' : '-'}₹{txn.amount.toLocaleString("en-IN")}
                  </p>
                </motion.div>
              ))
            )}
          </div>
        </motion.div>
      </motion.div>
    </MobileLayout>
  );
}
