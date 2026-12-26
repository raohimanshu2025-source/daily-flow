import { useRef, useState } from "react";
import BotCheck, { BOT_CHECK_ON, type BotCheckHandle } from "@/components/BotCheck";
import { safeNextPath } from "@/lib/safe-next";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { isNative, nativeGoogleSignIn } from "@/lib/native";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Mail, Lock, Eye, EyeOff, Phone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { authErrorKey, isEmailNotConfirmed } from "@/lib/auth-error";
import { rememberPendingEmail } from "@/lib/pending-email";
import { FEATURES } from "@/lib/features";
import { useLanguage } from "@/hooks/use-language";
import LangToggle from "@/components/LangToggle";
import logo from "@/assets/rozanapay-logo.png";

export default function PhoneLogin() {
  const [mode, setMode] = useState<'phone' | 'email'>('email');
  const [phone, setPhone] = useState("");
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState<string>(location.state?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(searchParams.get("signup") === "1"); // "Get started free" opens Create account
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const botCheck = useRef<BotCheckHandle>(null);
  const navigate = useNavigate();
  useLanguage(); // re-render on Hindi/English switch
  const nextParam = searchParams.get("next");
  const safeNext = safeNextPath(nextParam, window.location.origin);
  const goNext = (fallback: string) => {
    if (safeNext) {
      window.location.href = safeNext;
    } else {
      navigate(fallback);
    }
  };

  const handlePhoneLogin = async () => {
    if (phone.length !== 10) return;
    setLoading(true);
    const fullPhone = `+91${phone}`;

    // Phase 1: server-side OTP rate limit (5 / 15 min)
    const { data: allowed, error: rlErr } = await supabase.rpc('check_otp_rate_limit', { _phone: fullPhone });
    if (rlErr) {
      setLoading(false);
      toast.error(t("login.rateErr"));
      return;
    }
    if (allowed === false) {
      setLoading(false);
      toast.error(t("login.tooMany"));
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({ phone: fullPhone });
    // Record this attempt regardless of success to throttle abuse
    await supabase.rpc('record_otp_attempt', { _phone: fullPhone });
    setLoading(false);
    if (error) { toast.error(t(authErrorKey(error))); return; }
    toast.success(t("login.otpSent"));
    navigate("/onboarding/otp", { state: { phone, next: safeNext } });
  };

  const handleEmailAuth = async () => {
    if (!email || !password) return;
    // Supabase Auth requires 8+ characters (Authentication -> Email -> Minimum password length).
    if (isSignUp && password.length < 8) { toast.error(t("rp.err.tooShort")); return; }
    if (BOT_CHECK_ON && !captcha) { toast.error(t("bot.wait")); return; }
    const captchaToken = captcha ?? undefined;
    setLoading(true);
    if (isSignUp) {
      const emailRedirect = safeNext ? window.location.origin + safeNext : window.location.origin;
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: emailRedirect, captchaToken } });
      setLoading(false);
      botCheck.current?.reset(); // each check works once
      if (error) { toast.error(t(authErrorKey(error))); return; }
      // Email already has an account: Supabase answers "ok" but sends no email (it returns a user
      // with no identities). Say so and switch to sign-in instead of waiting for a mail that never comes.
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        toast.error(t("login.exists"));
        setIsSignUp(false);
        return;
      }
      toast.success(t("login.created"));
      if (!data.session) {
        // Email must be verified first: there is no session yet, so say what to do next.
        rememberPendingEmail(email);
        navigate("/verify-email");
        return;
      }
      goNext("/onboarding/profile");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
      setLoading(false);
      botCheck.current?.reset(); // each check works once
      if (error) {
        toast.error(t(authErrorKey(error)));
        if (isEmailNotConfirmed(error)) { rememberPendingEmail(email); navigate("/verify-email"); }
        return;
      }
      rememberPendingEmail(null);
      goNext("/dashboard");
    }
  };

  const handleGoogleLogin = async () => {
    if (isNative()) {
      // Android: sign in through the phone's browser, then come back to the app (see native.ts).
      const err = await nativeGoogleSignIn();
      if (err) toast.error(err.includes("not enabled") ? t("login.googleNA") : t("login.googleFail"));
      return;
    }
    const redirectUri = safeNext ? window.location.origin + safeNext : window.location.origin;
    // Standard Supabase Google sign-in (works on any host once the Google
    // provider is enabled in Supabase Auth settings).
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectUri } });
    if (error) toast.error(error.message.includes("not enabled") ? t("login.googleNA") : t(authErrorKey(error)));
  };

  const divider = (text: string) => (
    <div className="flex items-center gap-3 my-6">
      <div className="flex-1 h-px bg-border" />
      <span className="text-xs text-muted-foreground font-semibold bg-background px-3 rounded-full">{text}</span>
      <div className="flex-1 h-px bg-border" />
    </div>
  );
  const googleButton = (
    <motion.button whileTap={{ scale: 0.97 }} onClick={handleGoogleLogin}
      className="w-full py-4 rounded-2xl border-2 border-border bg-card text-foreground font-bold flex items-center justify-center gap-3 transition-all shadow-card hover:shadow-elevated hover:border-primary/20">
      <svg className="w-5 h-5" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
      </svg>
      {t("login.google")}
    </motion.button>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden overflow-clip">
      {/* Decorative background */}
      <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-primary/5 blur-3xl" />
      <div className="absolute top-1/2 -left-20 w-60 h-60 rounded-full bg-secondary/5 blur-3xl" />
      <div className="absolute inset-0 dots-pattern opacity-20" />

      {/* Top gradient bar */}
      <div className="h-36 gradient-hero animated-gradient relative">
        <button onClick={() => navigate("/")} className="absolute top-6 left-5 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center active:scale-90 transition-transform">
          <ArrowLeft className="h-5 w-5 text-white" />
        </button>
        <LangToggle variant="glass" className="absolute top-6 right-5" />
        <div className="absolute bottom-0 left-0 right-0 h-8 bg-background rounded-t-[2rem]" />
      </div>

      <div className="px-6 -mt-4 flex-1 relative z-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 100 }}>
          {/* Logo + Header */}
          <div className="flex items-center gap-3 mb-6">
            <motion.div
              className="w-14 h-14 rounded-2xl logo-tile flex items-center justify-center"
              animate={{ rotate: [0, 3, -3, 0] }}
              transition={{ duration: 4, repeat: Infinity }}
            >
              <img src={logo} alt="" className="w-8 h-8 object-contain" />
            </motion.div>
            <div>
              <h1 className="text-2xl font-black text-foreground">
                {isSignUp ? t("login.createTitle") : t("login.welcomeTitle")} 
                <span className="inline-block ml-1">{isSignUp ? '🎉' : '👋'}</span>
              </h1>
              <p className="text-sm text-muted-foreground font-medium">{isSignUp ? t("login.signupSub") : t("login.signinSub")}</p>
            </div>
          </div>

          {/* Mode Toggle - pill style */}
          {FEATURES.phoneLogin && <div className="flex gap-1 p-1 bg-muted rounded-2xl mb-6 relative">
            {(['email', 'phone'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)}
                className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all relative z-10 flex items-center justify-center gap-2 ${
                  mode === m ? 'text-primary-foreground' : 'text-muted-foreground'
                }`}>
                {mode === m && (
                  <motion.div
                    layoutId="auth-mode-bg"
                    className="absolute inset-0 gradient-primary rounded-xl shadow-glow"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  {m === 'email' ? <><Mail className="h-4 w-4" /> {t("login.email")}</> : <><Phone className="h-4 w-4" /> {t("login.phone")}</>}
                </span>
              </button>
            ))}
          </div>}

          {FEATURES.googleLogin && isSignUp && <>
          {googleButton}
          {divider(t("login.orEmail"))}
          </>}

          <AnimatePresence mode="wait">
            <motion.div key={mode} initial={{ opacity: 0, x: mode === 'email' ? -20 : 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: mode === 'email' ? 20 : -20 }} transition={{ duration: 0.2 }}>
              {FEATURES.phoneLogin && mode === 'phone' ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="px-4 py-4 rounded-2xl bg-muted text-foreground font-bold text-base border-2 border-primary/20">🇮🇳 +91</div>
                    <input type="tel" maxLength={10} value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                      placeholder={t("login.mobilePh")}
                      className="flex-1 px-4 py-4 rounded-2xl bg-muted text-foreground text-base font-semibold placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:bg-card border-2 border-transparent focus:border-primary/30 transition-all"
                      autoFocus />
                  </div>
                  <motion.button whileTap={{ scale: 0.97 }} onClick={handlePhoneLogin} disabled={phone.length !== 10 || loading}
                    className="w-full py-4 rounded-2xl gradient-primary text-primary-foreground font-bold text-base disabled:opacity-40 transition-all shadow-glow relative overflow-hidden">
                    <div className="absolute inset-0 shimmer" />
                    <span className="relative z-10">
                      {loading ? <span className="flex items-center justify-center gap-2"><span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> {t("login.sending")}</span> : <>📲 {t("login.sendOtp")}</>}
                    </span>
                  </motion.button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                      <Mail className="h-4 w-4 text-primary" />
                    </div>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("login.emailPh")}
                      className="w-full pl-14 pr-4 py-4 rounded-2xl bg-muted text-foreground text-base font-semibold placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:bg-card border-2 border-transparent focus:border-primary/30 transition-all" />
                  </div>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-secondary/10 flex items-center justify-center">
                      <Lock className="h-4 w-4 text-secondary" />
                    </div>
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("login.passwordPh")}
                      className="w-full pl-14 pr-14 py-4 rounded-2xl bg-muted text-foreground text-base font-semibold placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:bg-card border-2 border-transparent focus:border-primary/30 transition-all" />
                    <button onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-muted-foreground/10 flex items-center justify-center">
                      {showPassword ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
                    </button>
                  </div>
                  <BotCheck ref={botCheck} onToken={setCaptcha} />
                  <motion.button whileTap={{ scale: 0.97 }} onClick={handleEmailAuth} disabled={!email || !password || loading || (BOT_CHECK_ON && !captcha)}
                    className="w-full py-4 rounded-2xl gradient-primary text-primary-foreground font-bold text-base disabled:opacity-40 transition-all shadow-glow relative overflow-hidden">
                    <div className="absolute inset-0 shimmer" />
                    <span className="relative z-10 flex items-center justify-center gap-2">
                      {loading ? <><span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> {t("login.wait")}</> : 
                        isSignUp ? <><Sparkles className="h-5 w-5" /> {t("login.createBtn")}</> : <>{t("login.signinBtn")} 🚀</>}
                    </span>
                  </motion.button>
                  <button onClick={() => setIsSignUp(!isSignUp)} className="w-full text-center text-sm font-bold py-2">
                    <span className="text-muted-foreground">{isSignUp ? t("login.haveAcc") : t("login.noAcc")}{" "}</span>
                    <span className="text-primary">{isSignUp ? t("login.signinLink") : t("login.signupLink")}</span>
                  </button>
                  {!isSignUp && (
                    <button onClick={() => navigate("/forgot-password")} className="w-full text-center text-xs text-muted-foreground font-semibold py-1 hover:text-primary transition-colors">
                      {t("login.forgot")} 🔑
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Existing users: Google below the form. New users see it first (easiest way in). */}
          {FEATURES.googleLogin && !isSignUp && <>
          {divider(t("login.or"))}
          {googleButton}
          </>}

          {/* Trust badges */}
          <div className="flex items-center justify-center gap-4 mt-6 mb-4">
            {[`🔒 ${t("login.secure")}`, `⚡ ${t("login.fast")}`, `💯 ${t("login.free")}`].map(badge => (
              <span key={badge} className="text-xs font-bold text-muted-foreground bg-muted px-3 py-1.5 rounded-full">{badge}</span>
            ))}
          </div>
          <p className="text-[11px] text-center text-muted-foreground mb-2">
            {t("legal.agree")}{" "}
            <button onClick={() => navigate("/terms")} className="text-primary font-semibold">{t("legal.terms")}</button>{" "}
            {t("legal.and")}{" "}
            <button onClick={() => navigate("/privacy")} className="text-primary font-semibold">{t("legal.privacy")}</button>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
