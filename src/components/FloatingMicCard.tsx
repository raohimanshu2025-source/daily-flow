import { useEffect, useState } from "react";
import { Mic, X } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { track } from "@/lib/track";
import { useLanguage } from "@/hooks/use-language";
import {
  closeFloatingMicTip, floatingMicStatus, floatingMicTipClosed, turnOffFloatingMic, turnOnFloatingMic, type FloatingMicState,
} from "@/lib/floating-mic";

/**
 * Floating mic control (Android app only).
 * "tip": dashboard suggestion, hidden once on or closed. "setting": switch on the Notifications screen.
 */
export default function FloatingMicCard({ variant }: { variant: "tip" | "setting" }) {
  useLanguage();
  const [state, setState] = useState<FloatingMicState | null>(null);
  const [closed, setClosed] = useState(floatingMicTipClosed());
  const refresh = () => void floatingMicStatus().then(setState);

  // Also re-check when the person comes back from Android's permission page.
  useEffect(() => {
    refresh();
    const onBack = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onBack);
    return () => document.removeEventListener("visibilitychange", onBack);
  }, []);

  if (!state?.supported) return null;
  if (variant === "tip" && (state.on || closed)) return null;

  const turnOn = async () => {
    track("floating_mic", { action: "on" });
    try {
      const { allowed } = await turnOnFloatingMic();
      if (allowed) toast.success(t("mic.floatOnToast"));
    } catch { toast.error(t("mic.floatFailed")); }
    refresh();
  };
  const turnOff = async () => {
    track("floating_mic", { action: "off" });
    await turnOffFloatingMic().catch(() => {});
    refresh();
  };

  if (variant === "tip") {
    return (
      <div className="relative flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card border border-primary/20 mb-5">
        <div className="w-14 h-14 rounded-full gradient-primary flex items-center justify-center shrink-0">
          <Mic className="h-7 w-7 text-primary-foreground" />
        </div>
        <div className="flex-1 min-w-0 pr-8">
          <p className="font-black text-foreground text-sm">{t("mic.floatTitle")}</p>
          <p className="text-xs text-muted-foreground font-semibold">{t("mic.floatBody")}</p>
          <button onClick={turnOn} className="mt-2 min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold">
            {t("rem.turnOn")}
          </button>
          <p className="mt-1.5 text-[11px] text-muted-foreground">{t("mic.floatHow")}</p>
        </div>
        <button aria-label={t("rem.close")} onClick={() => { closeFloatingMicTip(); setClosed(true); }}
          className="absolute top-0 right-0 w-11 h-11 flex items-center justify-center">
          <X className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card mb-4">
      <div className="w-11 h-11 rounded-full gradient-primary flex items-center justify-center shrink-0">
        <Mic className="h-5 w-5 text-primary-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-black text-foreground text-sm">{t("mic.floatSetting")}</p>
        <p className="text-xs text-muted-foreground font-semibold">{t("mic.floatBody")}</p>
      </div>
      <button role="switch" aria-checked={state.on} aria-label={t("mic.floatSetting")} onClick={state.on ? turnOff : turnOn}
        className={`w-14 h-8 rounded-full p-1 transition-colors shrink-0 ${state.on ? "bg-success" : "bg-muted"}`}>
        <span className={`block w-6 h-6 rounded-full bg-card shadow transition-transform ${state.on ? "translate-x-6" : ""}`} />
      </button>
    </div>
  );
}
