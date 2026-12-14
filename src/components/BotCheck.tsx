// Cloudflare Turnstile "are you a person?" check for sign-up, sign-in and password emails.
// Most people see only a small tick that passes by itself; no puzzles in normal use.
// The token goes to Supabase Auth as `captchaToken`; Supabase checks it with the secret key
// (stored only in Supabase -> Authentication -> Attack Protection). Each token works once,
// so call reset() after every attempt.
// If VITE_TURNSTILE_SITE_KEY is empty the check is switched off and `ready` is always true.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { t, getLang } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? "";
export const BOT_CHECK_ON = SITE_KEY.length > 0;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window { turnstile?: Turnstile }
}

let scriptPromise: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_URL;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("no turnstile")));
    s.onerror = () => { scriptPromise = null; s.remove(); reject(new Error("load failed")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export type BotCheckHandle = { reset: () => void };

type Props = { onToken: (token: string | null) => void };

const BotCheck = forwardRef<BotCheckHandle, Props>(function BotCheck({ onToken }, ref) {
  const { lang } = useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }), []);

  useEffect(() => {
    if (!BOT_CHECK_ON) return;
    let cancelled = false;
    let gotToken = false;
    setFailed(false);
    onTokenRef.current(null);
    // If no answer comes (slow network, old phone browser), offer a retry instead of a greyed-out button forever.
    const slow = window.setTimeout(() => { if (!cancelled && !gotToken) setFailed(true); }, 15_000);
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !box.current) return;
        widgetId.current = ts.render(box.current, {
          sitekey: SITE_KEY,
          language: getLang() === "hi" ? "hi" : "en",
          theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
          size: "flexible",
          callback: (token: string) => { gotToken = true; setFailed(false); onTokenRef.current(token); },
          "expired-callback": () => onTokenRef.current(null),
          "timeout-callback": () => onTokenRef.current(null),
          "error-callback": () => { onTokenRef.current(null); setFailed(true); return true; },
        });
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      window.clearTimeout(slow);
      if (widgetId.current && window.turnstile) {
        try { window.turnstile.remove(widgetId.current); } catch { /* already gone */ }
      }
      widgetId.current = null;
    };
    // Re-draw when the language changes (the check shows its own text) or on retry.
  }, [lang, attempt]);

  if (!BOT_CHECK_ON) return null;

  return (
    <div className="space-y-2">
      <div ref={box} className="min-h-[65px] w-full flex items-center justify-center" />
      {failed && (
        <button
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-warning/10 text-foreground text-sm font-bold border border-warning/30"
        >
          <RefreshCw className="h-4 w-4" /> {t("bot.failed")}
        </button>
      )}
    </div>
  );
});

export default BotCheck;
