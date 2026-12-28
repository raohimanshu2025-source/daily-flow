import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Mic } from "lucide-react";
import { t } from "@/lib/i18n";
import { track } from "@/lib/track";
import { loadScreen } from "@/lib/load-screen";
import { SPEAK_EVENT, takeSpeakRequest } from "@/lib/speak";

const VoiceLogSheet = lazy(() => loadScreen(() => import("@/components/VoiceLogSheet")));

// Screens with their own typing bar at the bottom, or for staff.
const HIDDEN_ON = ["/chatbot", "/admin", "/kyc"];
const isTypingBox = (el: EventTarget | null) =>
  el instanceof HTMLElement && el.matches("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select");

/** Big round mic on every signed-in screen. One tap starts listening. */
export default function MicButton() {
  const { pathname } = useLocation();
  // "tap": the person pressed this mic, so listen at once. "outside": opened by the floating mic, so
  // show the sheet but never start the microphone without a tap inside RozanaPay.
  const [open, setOpen] = useState<"tap" | "outside" | null>(null);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const onAsk = () => { if (takeSpeakRequest()) { track("mic_open", { from: "floating" }); setOpen("outside"); } };
    onAsk();
    window.addEventListener(SPEAK_EVENT, onAsk);
    return () => window.removeEventListener(SPEAK_EVENT, onAsk);
  }, []);

  // While the keyboard is up the mic would sit on top of the box being typed in.
  useEffect(() => {
    const on = (e: FocusEvent) => setTyping(isTypingBox(e.target));
    const off = () => setTyping(false);
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => { document.removeEventListener("focusin", on); document.removeEventListener("focusout", off); };
  }, []);

  const hidden = typing || HIDDEN_ON.some((p) => pathname.startsWith(p));
  return (
    <>
      {!hidden && (
        <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none safe-bottom">
          <div className="max-w-md mx-auto px-4 pb-[84px] flex justify-end">
            <button
              onClick={() => { track("mic_open", { from: "app" }); setOpen("tap"); }}
              aria-label={t("voice.tapToSpeak")}
              className="pointer-events-auto w-[72px] h-[72px] rounded-full gradient-primary text-primary-foreground shadow-elevated border-4 border-card flex flex-col items-center justify-center active:scale-95 transition-transform"
            >
              <Mic className="h-7 w-7" strokeWidth={2.5} />
              <span className="text-[11px] leading-tight font-black">{t("mic.label")}</span>
            </button>
          </div>
        </div>
      )}
      {open && (
        <Suspense fallback={null}>
          <VoiceLogSheet open autoStart={open === "tap"} onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </>
  );
}
