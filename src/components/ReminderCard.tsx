import { useState } from "react";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { remindersSupported, getReminder, enableReminder, disableReminder, dismissReminderTip } from "@/lib/reminders";

/**
 * Daily reminder control (Android app only).
 * variant "tip": dashboard suggestion, hidden once turned on or closed.
 * variant "setting": on/off switch for the Notifications screen.
 */
export default function ReminderCard({ variant }: { variant: "tip" | "setting" }) {
  useLanguage();
  const [state, setState] = useState(getReminder());
  const [busy, setBusy] = useState(false);
  if (!remindersSupported()) return null;
  if (variant === "tip" && (state.enabled || state.dismissed)) return null;

  const turnOn = async () => {
    setBusy(true);
    const r = await enableReminder().catch(() => "denied" as const);
    setBusy(false);
    if (r === "on") toast.success(t("rem.onToast"));
    else toast.error(t("rem.denied"));
    setState(getReminder());
  };
  const turnOff = async () => {
    setBusy(true);
    await disableReminder();
    setBusy(false);
    setState(getReminder());
  };

  if (variant === "tip") {
    return (
      <div className="relative flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card border border-warning/30 mb-5">
        <div className="w-11 h-11 rounded-xl bg-warning/15 flex items-center justify-center shrink-0">
          <Bell className="h-5 w-5 text-warning" />
        </div>
        <div className="flex-1 min-w-0 pr-6">
          <p className="font-black text-foreground text-sm">{t("rem.tipTitle")}</p>
          <p className="text-xs text-muted-foreground font-semibold">{t("rem.tipBody")}</p>
          <button disabled={busy} onClick={turnOn}
            className="mt-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold disabled:opacity-60">
            {t("rem.turnOn")}
          </button>
        </div>
        <button aria-label={t("rem.close")} onClick={() => { dismissReminderTip(); setState(getReminder()); }}
          className="absolute top-3 right-3 w-7 h-7 rounded-full bg-muted flex items-center justify-center">
          <X className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 bg-card rounded-2xl p-4 shadow-card mb-4">
      <div className="w-11 h-11 rounded-xl bg-warning/15 flex items-center justify-center shrink-0">
        <Bell className="h-5 w-5 text-warning" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-black text-foreground text-sm">{t("rem.settingTitle")}</p>
        <p className="text-xs text-muted-foreground font-semibold">{state.enabled ? t("rem.settingOn") : t("rem.settingOff")}</p>
      </div>
      <button role="switch" aria-checked={state.enabled} aria-label={t("rem.settingTitle")} disabled={busy}
        onClick={state.enabled ? turnOff : turnOn}
        className={`w-14 h-8 rounded-full p-1 transition-colors disabled:opacity-60 ${state.enabled ? "bg-success" : "bg-muted"}`}>
        <span className={`block w-6 h-6 rounded-full bg-card shadow transition-transform ${state.enabled ? "translate-x-6" : ""}`} />
      </button>
    </div>
  );
}
