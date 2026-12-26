import { useEffect, useRef, useState } from "react";
import BotCheck, { BOT_CHECK_ON, type BotCheckHandle } from "@/components/BotCheck";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { ArrowLeft, Mail, CheckCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";
import { t } from "@/lib/i18n";
import { authErrorKey } from "@/lib/auth-error";
import { pendingEmail, rememberPendingEmail } from "@/lib/pending-email";
import LangToggle from "@/components/LangToggle";
import logo from "@/assets/rozanapay-logo.png";

const verifySteps = ["ve.step1", "ve.step2", "ve.step3", "ve.step4"];

export default function VerifyEmail() {
  useLanguage();
  const { user, loading: authLoading } = useAuth();
  // Right after sign-up there is no session yet, only the address we sent the link to.
  const email = user?.email ?? pendingEmail();
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const botCheck = useRef<BotCheckHandle>(null);
  const navigate = useNavigate();

  // Link opened in this browser (e.g. another tab): carry on by itself. Nothing to verify: go back.
  useEffect(() => {
    if (authLoading) return;
    if (user?.email_confirmed_at) { rememberPendingEmail(null); navigate("/dashboard", { replace: true }); }
    else if (!email) navigate("/", { replace: true });
  }, [authLoading, user, email, navigate]);

  const handleResend = async () => {
    if (!email) return;
    if (BOT_CHECK_ON && !captcha) { toast.error(t("bot.wait")); return; }
    setLoading(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { captchaToken: captcha ?? undefined },
    });
    setLoading(false);
    botCheck.current?.reset(); // each check works once
    if (error) {
      toast.error(t(authErrorKey(error)));
      return;
    }
    toast.success(t("ve.toast.resent"));
  };

  const handleCheckVerification = async () => {
    if (!user) {
      // The link may have been opened in another browser: sign in here with the same email.
      toast.info(t("login.nowSignin"));
      navigate("/onboarding/phone", { state: { email } });
      return;
    }
    // Refresh the session to check if email is now verified
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      toast.error(t("ve.toast.refreshFailed"));
      return;
    }
    if (data.user?.email_confirmed_at) {
      toast.success(t("ve.toast.verified"));
      navigate("/dashboard");
    } else {
      toast.info(t("ve.toast.notYet"));
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden overflow-clip">
      <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-accent/5 blur-3xl" />
      <div className="absolute inset-0 dots-pattern opacity-20" />

      <div className="h-36 gradient-hero animated-gradient relative">
        <button onClick={() => navigate("/")} aria-label={t("ve.back")} className="absolute top-6 left-5 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center">
          <ArrowLeft className="h-5 w-5 text-white" />
        </button>
        <LangToggle variant="glass" className="absolute top-6 right-5" />
        <div className="absolute bottom-0 left-0 right-0 h-8 bg-background rounded-t-[2rem]" />
      </div>

      <div className="px-6 -mt-4 flex-1 relative z-10 flex flex-col items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md text-center"
        >
          <motion.div
            className="w-20 h-20 rounded-3xl gradient-accent flex items-center justify-center shadow-glow-accent mx-auto mb-6"
            animate={{ rotate: [0, 5, -5, 0] }}
            transition={{ duration: 4, repeat: Infinity }}
          >
            <Mail className="h-10 w-10 text-white" />
          </motion.div>

          <h1 className="text-2xl font-black text-foreground mb-2">{t("ve.title")}</h1>
          <p className="text-sm text-muted-foreground mb-2 font-medium">
            {t("ve.sentTo")}
          </p>
          <p className="text-base font-bold text-primary mb-6">{email}</p>

          <div className="bg-card rounded-2xl p-5 shadow-card border border-border/50 mb-5 text-left">
            <h3 className="text-sm font-bold text-foreground mb-3">{t("ve.stepsTitle")}</h3>
            <div className="space-y-2">
              {verifySteps.map((step, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full gradient-primary flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-white">{i + 1}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{t(step)}</p>
                </div>
              ))}
            </div>
            <p className="text-xs font-semibold text-foreground mt-3">{t("ve.spam")}</p>
          </div>

          <div className="space-y-3">
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={handleCheckVerification}
              className="w-full py-4 rounded-2xl gradient-primary text-primary-foreground font-bold text-base shadow-glow relative overflow-hidden"
            >
              <div className="absolute inset-0 shimmer" />
              <span className="relative z-10 flex items-center justify-center gap-2">
                <CheckCircle className="h-5 w-5" /> {t("ve.verifiedBtn")}
              </span>
            </motion.button>

            <BotCheck ref={botCheck} onToken={setCaptcha} />
            <button
              onClick={handleResend}
              disabled={loading || (BOT_CHECK_ON && !captcha)}
              className="w-full py-3 rounded-2xl border-2 border-primary/20 text-primary font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" /> {t("ve.sending")}</>
              ) : (
                <><RefreshCw className="h-4 w-4" /> {t("ve.resend")}</>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
