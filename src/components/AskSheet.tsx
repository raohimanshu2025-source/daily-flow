import { useEffect, useRef, useState } from "react";
import { Mic, Square, Send, Volume2, X, HelpCircle, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { t, getLang, dateLocale } from "@/lib/i18n";
import { localDayKey } from "@/lib/dates";
import { useLanguage } from "@/hooks/use-language";
import { useCloseOnBack } from "@/lib/back-stack";
import { useIncomeLogs, useExpenses, useSavingsGoals } from "@/hooks/use-cloud-data";
import { parseQuestion, queryFromAi, answer, type AskQuery } from "@/lib/ask";
import { answerText } from "@/lib/ask-text";
import { sourceLabel } from "@/lib/sources";
import { track } from "@/lib/track";

// "Ask about my money": the phone reads the question first; only questions it cannot read
// (and spoken ones, which need turning into text) go to the AI, which gets the question alone
// and never any amounts. Totals are added up here, from the person's own entries.
const MAX_SECONDS = 10;
const pickMimeType = () =>
  typeof MediaRecorder === "undefined" ? undefined
    : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m));
const blobToBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onloadend = () => resolve(String(r.result).split(",")[1] ?? "");
  r.onerror = reject;
  r.readAsDataURL(blob);
});

function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const lang = getLang() === "hi" ? "hi-IN" : "en-IN";
    u.lang = lang;
    const v = synth.getVoices().find((x) => x.lang?.replace("_", "-").toLowerCase() === lang.toLowerCase());
    if (v) u.voice = v;
    u.rate = 0.95;
    synth.speak(u);
  } catch { /* speaking is a bonus; the answer is always shown */ }
}

type Stage = "idle" | "recording" | "thinking" | "answer" | "unclear";

export default function AskSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useLanguage();
  useCloseOnBack(open, onClose);
  const { data: incomes = [], isSuccess: incLoaded } = useIncomeLogs();
  const { data: expenses = [], isSuccess: expLoaded } = useExpenses();
  const { data: savings = [], isSuccess: savLoaded } = useSavingsGoals();
  const [stage, setStage] = useState<Stage>("idle");
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [heard, setHeard] = useState(false);      // the question came from the microphone
  const [editing, setEditing] = useState(false);  // fixing the heard words
  const [fix, setFix] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const canRecord = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!pickMimeType();
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  const stopAll = () => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    recRef.current?.stream.getTracks().forEach((tr) => tr.stop());
    recRef.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  };
  useEffect(() => {
    if (open) { setStage("idle"); setText(""); setAsked(""); setLines([]); setHeard(false); setEditing(false); }
    return stopAll;
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (q: AskQuery, via: string, how: "phone" | "ai") => {
    // Never answer "₹0" from records that did not load.
    if (!(incLoaded && expLoaded && savLoaded)) { toast.error(t("load.notSaved")); setStage("idle"); return; }
    const res = answer(q, { incomes: incomes as any, expenses: expenses as any, savings: savings as any }, (iso) => localDayKey(iso));
    const out = answerText(res, {
      lang: getLang(),
      tr: t,
      catLabel: (c) => t(`expense.${c}`),
      workLabel: sourceLabel,
      dateLabel: (k) => new Date(`${k}T12:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }),
    });
    setLines(out);
    setStage("answer");
    track("ask_used", { via, how, metric: q.metric });
    if (canSpeak) speak(out.join(" "));
  };

  const callAi = async (payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("voice-log", { body: { mode: "ask", ...payload } });
    if (error || !data || data.error) {
      let code = data?.error ?? "";
      try { code = code || (await (error as any)?.context?.json())?.error || ""; } catch { /* ignore */ }
      toast.error(code === "BUSY" ? t("voice.busy") : code === "NOT_CONFIGURED" ? t("voice.notReady") : t("voice.failed"));
      return null;
    }
    return data;
  };

  const askText = async (question: string, via: string) => {
    const qText = question.trim();
    if (!qText) return;
    setAsked(qText);
    setEditing(false);
    if (via !== "edit") setHeard(false);
    const local = parseQuestion(qText, localDayKey());
    if (local.ok) return show(local.query, via, "phone");
    setStage("thinking");
    const ai = await callAi({ text: qText.slice(0, 300) });
    if (!ai) { setStage("idle"); return; }
    const fromAi = queryFromAi(ai, localDayKey());
    if (fromAi.ok) return show(fromAi.query, via, "ai");
    setStage("unclear");
    track("ask_used", { via, how: "unclear" });
  };

  const pick = (metricWord: string) => {
    const r = parseQuestion(`${asked} ${metricWord}`, localDayKey());
    if (r.ok) show(r.query, "pick", "phone");
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = async () => {
        if (timer.current) window.clearInterval(timer.current);
        timer.current = null;
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks.current, { type: rec.mimeType || mimeType || "audio/webm" });
        if (blob.size < 1200) { toast.error(t("voice.tooShort")); setStage("idle"); return; }
        setStage("thinking");
        const ai = await callAi({ audio: await blobToBase64(blob), mimeType: blob.type });
        if (!ai) { setStage("idle"); return; }
        const said = String(ai.transcript ?? "").trim();
        setAsked(said);
        setHeard(true);
        const local = said ? parseQuestion(said, localDayKey()) : { ok: false as const };
        if (local.ok) return show(local.query, "voice", "phone");
        const fromAi = queryFromAi(ai, localDayKey());
        if (fromAi.ok) return show(fromAi.query, "voice", "ai");
        setStage("unclear");
        track("ask_used", { via: "voice", how: "unclear" });
      };
      recRef.current = rec;
      rec.start();
      setSeconds(0);
      setStage("recording");
      timer.current = window.setInterval(() => {
        setSeconds((s) => { if (s + 1 >= MAX_SECONDS && rec.state === "recording") rec.stop(); return s + 1; });
      }, 1000);
    } catch {
      toast.error(t("voice.micDenied"));
    }
  };
  const stopRecording = () => { if (recRef.current?.state === "recording") recRef.current.stop(); };

  if (!open) return null;
  const examples = ["ask.ex1", "ask.ex2", "ask.ex3", "ask.ex4"];

  return (
    <div className="fixed inset-0 bg-foreground/50 z-[60] flex items-end" onClick={onClose}>
      <div className="bg-card w-full max-w-md mx-auto rounded-t-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto overscroll-contain animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-foreground">{t("ask.title")}</h2>
          <button onClick={onClose} aria-label={t("rem.close")}><X className="h-5 w-5 text-muted-foreground" /></button>
        </div>

        {asked && stage !== "idle" && !editing && (
          <div className="mb-3">
            {heard && <p className="text-[11px] font-semibold text-muted-foreground text-right mb-1">{t("voice.heard")}</p>}
            <div className="flex justify-end items-center gap-2">
              <p className="max-w-[80%] rounded-2xl rounded-br-md bg-primary/10 border border-primary/40 px-4 py-2.5 text-sm text-foreground">{asked}</p>
              {heard && stage !== "thinking" && (
                <button onClick={() => { setFix(asked); setEditing(true); }} aria-label={t("ask.fix")}
                  className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0 active:scale-95">
                  <Pencil className="h-4 w-4 text-foreground" />
                </button>
              )}
            </div>
            {heard && stage === "answer" && <p className="text-[11px] text-muted-foreground text-right mt-1">{t("ask.fixHint")}</p>}
          </div>
        )}
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); askText(fix, "edit"); }} className="mb-3">
            <p className="text-[11px] font-semibold text-muted-foreground mb-1">{t("voice.heard")}</p>
            <div className="flex items-center gap-2">
              <input value={fix} onChange={(e) => setFix(e.target.value.slice(0, 300))} autoFocus
                className="flex-1 min-w-0 px-4 py-3 rounded-2xl bg-primary/10 border border-primary/40 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
              <button type="submit" disabled={!fix.trim()} className="px-4 py-3 rounded-2xl gradient-primary text-white text-sm font-bold shrink-0 disabled:opacity-50">{t("ask.send")}</button>
            </div>
          </form>
        )}

        {stage === "thinking" && <p className="text-sm text-muted-foreground animate-pulse mb-4">{t("ask.thinking")}</p>}

        {stage === "answer" && (
          <div className="rounded-2xl border border-border p-4 mb-4">
            <p className="text-base font-extrabold text-foreground mb-1">{lines[0]}</p>
            {lines.slice(1).map((l, i) => <p key={i} className="text-sm text-muted-foreground">{l}</p>)}
            {canSpeak && (
              <button onClick={() => speak(lines.join(" "))} className="mt-3 flex items-center gap-1.5 px-3 py-2 rounded-full border border-border text-xs font-semibold text-foreground active:bg-muted">
                <Volume2 className="h-4 w-4" /> {t("ask.speakAgain")}
              </button>
            )}
          </div>
        )}

        {stage === "unclear" && (
          <div className="rounded-2xl border border-warning/40 bg-warning/5 p-4 mb-4">
            <p className="text-sm font-semibold text-foreground mb-3 flex gap-2"><HelpCircle className="h-4 w-4 shrink-0 mt-0.5 text-warning" /> {t("ask.unclear")}</p>
            <div className="flex gap-2">
              {[["ask.pickIncome", "kamai"], ["ask.pickExpense", "kharch"], ["ask.pickSavings", "bachat"]].map(([k, w]) => (
                <button key={k} onClick={() => pick(w)} className="flex-1 py-2.5 rounded-xl bg-muted text-sm font-semibold text-foreground active:scale-[0.97] transition-transform">{t(k)}</button>
              ))}
            </div>
          </div>
        )}

        {stage === "recording" ? (
          <button onClick={stopRecording} className="w-full py-4 rounded-2xl gradient-hero text-white font-bold flex items-center justify-center gap-2 mb-4">
            <Square className="h-4 w-4 fill-current" /> {t("ask.listening")} · {MAX_SECONDS - seconds}s
          </button>
        ) : (
          <>
            {stage !== "thinking" && (
              <>
                <p className="text-xs font-semibold text-muted-foreground mb-2">{t("ask.tryAsking")}</p>
                <div className="flex flex-wrap gap-2 mb-4">
                  {examples.map((k) => (
                    <button key={k} onClick={() => askText(t(k), "chip")} className="px-3 py-2 rounded-full border border-border text-xs font-medium text-foreground active:bg-muted">
                      {t(k)}
                    </button>
                  ))}
                </div>
              </>
            )}
            <form onSubmit={(e) => { e.preventDefault(); askText(text, "text"); setText(""); }} className="flex items-center gap-2">
              <input value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} placeholder={t("ask.typeHere")} disabled={stage === "thinking"}
                className="flex-1 min-w-0 px-4 py-3.5 rounded-full bg-muted text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
              {text.trim() ? (
                <button type="submit" aria-label={t("ask.send")} className="w-12 h-12 rounded-full gradient-primary flex items-center justify-center shrink-0">
                  <Send className="h-5 w-5 text-white" />
                </button>
              ) : canRecord && (
                <button type="button" onClick={startRecording} disabled={stage === "thinking"} aria-label={t("voice.cta")}
                  className="w-12 h-12 rounded-full gradient-hero flex items-center justify-center shrink-0 shadow-glow disabled:opacity-50">
                  <Mic className="h-5 w-5 text-white" />
                </button>
              )}
            </form>
          </>
        )}
        <p className="text-[11px] text-muted-foreground mt-3">{t("ask.onlyRead")}</p>
      </div>
    </div>
  );
}
