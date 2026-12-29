import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { lazy as reactLazy, Suspense, useEffect, type ComponentType } from "react";
import { MotionConfig } from "framer-motion";
import { isNetworkError } from "@/lib/outbox";
import { loadScreen } from "@/lib/load-screen";
import { listenForReminderTaps, refreshReminderText } from "@/lib/reminders";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { listenForAuthRedirect } from "@/lib/native";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import Welcome from "./pages/Welcome";

// Opens a screen; if its file is gone because the app was updated meanwhile, reloads once by itself.
const lazy = (load: () => Promise<{ default: ComponentType<any> }>) => reactLazy(() => loadScreen(load));
const PhoneLogin = lazy(() => import("./pages/onboarding/PhoneLogin"));
const OtpVerify = lazy(() => import("./pages/onboarding/OtpVerify"));
const ProfileSetup = lazy(() => import("./pages/onboarding/ProfileSetup"));
const ForgotPassword = lazy(() => import("./pages/onboarding/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/onboarding/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/onboarding/VerifyEmail"));
const loadDashboard = () => import("./pages/Dashboard");
const Dashboard = lazy(loadDashboard);
const loadIncome = () => import("./pages/Income");
const Income = lazy(loadIncome);
const loadSavings = () => import("./pages/Savings");
const Savings = lazy(loadSavings);
const loadLoans = () => import("./pages/Loans");
const Loans = lazy(loadLoans);
const Transactions = lazy(() => import("./pages/Transactions"));
const loadAnalytics = () => import("./pages/Analytics");
const Analytics = lazy(loadAnalytics);
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const loadServices = () => import("./pages/Services");
const Services = lazy(loadServices);
const Benefits = lazy(() => import("./pages/Benefits"));
const Skills = lazy(() => import("./pages/Skills"));
const SafeToSpend = lazy(() => import("./pages/SafeToSpend"));
const ComingSoon = lazy(() => import("./pages/ComingSoon"));
import { LIVE_SERVICES } from "./lib/features";
const UpiQr = lazy(() => import("./pages/UpiQr"));
const Bnpl = lazy(() => import("./pages/Bnpl"));
const DigitalGold = lazy(() => import("./pages/DigitalGold"));
const InsurancePage = lazy(() => import("./pages/Insurance"));
const Rewards = lazy(() => import("./pages/Rewards"));
const BillPayments = lazy(() => import("./pages/BillPayments"));
const ChatBotPage = lazy(() => import("./pages/ChatBot"));
const GroupSavingsPage = lazy(() => import("./pages/GroupSavings"));
const CreditExport = lazy(() => import("./pages/CreditExport"));
const Account = lazy(() => import("./pages/Account"));
const Trash = lazy(() => import("./pages/Trash"));
const SmartNudges = lazy(() => import("./pages/SmartNudges"));
const loadExpenses = () => import("./pages/Expenses");
const Expenses = lazy(loadExpenses);
const Notifications = lazy(() => import("./pages/Notifications"));
const KycUpload = lazy(() => import("./pages/KycUpload"));
const Support = lazy(() => import("./pages/Support"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
const NotFound = lazy(() => import("./pages/NotFound"));

// networkMode "always": without internet the app must still run its own code, which keeps income and
// expense entries on the phone (outbox) and says "no internet". The library's default silently
// freezes everything instead: the save button hung and an entry was lost if the app was closed.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
      refetchOnReconnect: true, // off by default with "always"
      retry: (count, err) => count < 3 && !(isNetworkError(err) && navigator.onLine === false),
    },
    mutations: { networkMode: "always" },
  },
});

// Each screen is downloaded only when it is first opened, so the first screen loads fast on weak signal.
function PageLoading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background" role="status" aria-live="polite">
      <div className="w-9 h-9 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
      <div className="text-primary text-base font-black">{t("common.opening")}</div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/" replace />;
  // Email verification enforcement: if signed up with email and not confirmed
  if (user.email && !user.email_confirmed_at && user.app_metadata?.provider === 'email') {
    return <Navigate to="/verify-email" replace />;
  }
  return <>{children}</>;
}

function HomeRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  return user ? <Navigate to="/dashboard" replace /> : <Welcome />;
}

function ReminderTaps() {
  const navigate = useNavigate();
  useEffect(() => { listenForReminderTaps(navigate); }, [navigate]);
  // Android Google sign-in comes back to the app through a deep link (native.ts).
  useEffect(() => {
    listenForAuthRedirect(
      () => navigate("/dashboard", { replace: true }),
      () => toast.error(t("login.googleFail")),
    );
  }, [navigate]);
  useEffect(() => {
    const onLang = () => { refreshReminderText(); };
    window.addEventListener('langchange', onLang);
    return () => window.removeEventListener('langchange', onLang);
  }, []);
  return null;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/onboarding/phone" element={<PhoneLogin />} />
      <Route path="/onboarding/otp" element={<OtpVerify />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route path="/terms" element={<LegalPage kind="terms" />} />
      <Route path="/delete-account" element={<LegalPage kind="delete" />} />
      <Route path="/onboarding/profile" element={<ProtectedRoute><ProfileSetup /></ProtectedRoute>} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/income" element={<ProtectedRoute><Income /></ProtectedRoute>} />
      <Route path="/savings" element={<ProtectedRoute><Savings /></ProtectedRoute>} />
      <Route path="/loans" element={<ProtectedRoute><Loans /></ProtectedRoute>} />
      <Route path="/transactions" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
      <Route path="/expenses" element={<ProtectedRoute><Expenses /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
      <Route path="/services" element={<ProtectedRoute><Services /></ProtectedRoute>} />
      <Route path="/safe-to-spend" element={<ProtectedRoute><SafeToSpend /></ProtectedRoute>} />
      <Route path="/skills" element={<ProtectedRoute><Skills /></ProtectedRoute>} />
      <Route path="/benefits" element={<ProtectedRoute><Benefits /></ProtectedRoute>} />
      <Route path="/upi-qr" element={<ProtectedRoute>{LIVE_SERVICES.upiQr ? <UpiQr /> : <ComingSoon service="upiQr" />}</ProtectedRoute>} />
      <Route path="/bnpl" element={<ProtectedRoute>{LIVE_SERVICES.bnpl ? <Bnpl /> : <ComingSoon service="bnpl" />}</ProtectedRoute>} />
      <Route path="/gold" element={<ProtectedRoute>{LIVE_SERVICES.gold ? <DigitalGold /> : <ComingSoon service="gold" />}</ProtectedRoute>} />
      <Route path="/insurance" element={<ProtectedRoute>{LIVE_SERVICES.insurance ? <InsurancePage /> : <ComingSoon service="insurance" />}</ProtectedRoute>} />
      <Route path="/rewards" element={<ProtectedRoute>{LIVE_SERVICES.rewards ? <Rewards /> : <ComingSoon service="rewards" />}</ProtectedRoute>} />
      <Route path="/bills" element={<ProtectedRoute>{LIVE_SERVICES.bills ? <BillPayments /> : <ComingSoon service="bills" />}</ProtectedRoute>} />
      <Route path="/chatbot" element={<ProtectedRoute><ChatBotPage /></ProtectedRoute>} />
      <Route path="/group-savings" element={<ProtectedRoute>{LIVE_SERVICES.groupSavings ? <GroupSavingsPage /> : <ComingSoon service="groupSavings" />}</ProtectedRoute>} />
      <Route path="/credit-export" element={<ProtectedRoute><CreditExport /></ProtectedRoute>} />
      <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />
      <Route path="/trash" element={<ProtectedRoute><Trash /></ProtectedRoute>} />
      <Route path="/smart-nudges" element={<ProtectedRoute><SmartNudges /></ProtectedRoute>} />
      <Route path="/kyc" element={<ProtectedRoute><KycUpload /></ProtectedRoute>} />
      <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
      <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <ReminderTaps />
          <AppRoutes />
        </BrowserRouter>
        </MotionConfig>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
