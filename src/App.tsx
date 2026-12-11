import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { listenForReminderTaps, refreshReminderText } from "@/lib/reminders";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import Welcome from "./pages/Welcome";
import PhoneLogin from "./pages/onboarding/PhoneLogin";
import OtpVerify from "./pages/onboarding/OtpVerify";
import ProfileSetup from "./pages/onboarding/ProfileSetup";
import ForgotPassword from "./pages/onboarding/ForgotPassword";
import ResetPassword from "./pages/onboarding/ResetPassword";
import VerifyEmail from "./pages/onboarding/VerifyEmail";
import Dashboard from "./pages/Dashboard";
import Income from "./pages/Income";
import Savings from "./pages/Savings";
import Loans from "./pages/Loans";
import Transactions from "./pages/Transactions";
import Analytics from "./pages/Analytics";
import AdminDashboard from "./pages/admin/AdminDashboard";
import LegalPage from "./pages/LegalPage";
import Services from "./pages/Services";
import Benefits from "./pages/Benefits";
import Skills from "./pages/Skills";
import SafeToSpend from "./pages/SafeToSpend";
import ComingSoon from "./pages/ComingSoon";
import { LIVE_SERVICES } from "./lib/features";
import UpiQr from "./pages/UpiQr";
import Bnpl from "./pages/Bnpl";
import DigitalGold from "./pages/DigitalGold";
import InsurancePage from "./pages/Insurance";
import Rewards from "./pages/Rewards";
import BillPayments from "./pages/BillPayments";
import ChatBotPage from "./pages/ChatBot";
import GroupSavingsPage from "./pages/GroupSavings";
import CreditExport from "./pages/CreditExport";
import SmartNudges from "./pages/SmartNudges";
import Expenses from "./pages/Expenses";
import Notifications from "./pages/Notifications";
import KycUpload from "./pages/KycUpload";
import Support from "./pages/Support";
import OAuthConsent from "./pages/OAuthConsent";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-pulse text-primary text-lg font-black">Loading...</div></div>;
  if (!user) return <Navigate to="/" replace />;
  // Email verification enforcement: if signed up with email and not confirmed
  if (user.email && !user.email_confirmed_at && user.app_metadata?.provider === 'email') {
    return <Navigate to="/verify-email" replace />;
  }
  return <>{children}</>;
}

function HomeRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-pulse text-primary text-lg font-black">Loading...</div></div>;
  return user ? <Navigate to="/dashboard" replace /> : <Welcome />;
}

function ReminderTaps() {
  const navigate = useNavigate();
  useEffect(() => { listenForReminderTaps(navigate); }, [navigate]);
  useEffect(() => {
    const onLang = () => { refreshReminderText(); };
    window.addEventListener('langchange', onLang);
    return () => window.removeEventListener('langchange', onLang);
  }, []);
  return null;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/onboarding/phone" element={<PhoneLogin />} />
      <Route path="/onboarding/otp" element={<OtpVerify />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route path="/terms" element={<LegalPage kind="terms" />} />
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
      <Route path="/smart-nudges" element={<ProtectedRoute><SmartNudges /></ProtectedRoute>} />
      <Route path="/kyc" element={<ProtectedRoute><KycUpload /></ProtectedRoute>} />
      <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
      <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ReminderTaps />
          <AppRoutes />
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
