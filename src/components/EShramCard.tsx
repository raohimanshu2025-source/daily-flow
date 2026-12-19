import { useState } from "react";
import { ShieldCheck, ExternalLink, X, ChevronDown, Phone } from "lucide-react";
import { t } from "@/lib/i18n";
import { useLanguage } from "@/hooks/use-language";
import { track } from "@/lib/track";
import { useQueryClient } from "@tanstack/react-query";
import { claimCoins } from "@/hooks/use-coins";

// Shown on the dashboard until the user says they have the card or closes it (per device).
// We only explain and link to the official portal: no Aadhaar or other details are asked for or stored.
const KEY = "rozanapay_eshram_v1";
const ESHRAM_URL = "https://eshram.gov.in/";

function getState(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
function setState(v: "have" | "closed") {
  try { localStorage.setItem(KEY, v); } catch { /* ignore */ }
}

export default function EShramCard({ age }: { age?: number | null }) {
  useLanguage();
  const [state, setLocal] = useState(getState());
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  if (state) return null;
  if (age != null && age > 0 && age < 16) return null;

  const done = (v: "have" | "closed") => {
    setState(v); setLocal(v);
    track(v === "have" ? "eshram_have" : "eshram_close");
    if (v === "have") claimCoins("eshram").then(() => qc.invalidateQueries({ queryKey: ["coins"] }));
  };
  const steps = t("ben.s.eshram.steps").split("|").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="relative bg-card rounded-2xl p-4 shadow-card border border-success/30 mb-5">
      <button aria-label={t("rem.close")} onClick={() => done("closed")}
        className="absolute top-2 right-2 w-11 h-11 rounded-full flex items-center justify-center">
        {/* 44 px tap area, same small grey circle as before */}
        <span className="w-7 h-7 rounded-full bg-muted flex items-center justify-center"><X className="h-3.5 w-3.5 text-muted-foreground" /></span>
      </button>
      <div className="flex items-start gap-3 pr-8">
        <div className="w-11 h-11 rounded-xl gradient-success flex items-center justify-center shrink-0">
          <ShieldCheck className="h-5 w-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-black text-foreground text-sm">{t("esh.title")}</p>
          <p className="text-xs text-muted-foreground font-semibold">{t("esh.body")}</p>
        </div>
      </div>

      {open && (
        <div className="bg-success/5 rounded-xl p-3 mt-3">
          <p className="text-[11px] font-bold text-success mb-1.5">{t("ben.howTo")}</p>
          <ol className="space-y-1.5">
            {steps.map((st, k) => (
              <li key={k} className="flex gap-2 text-xs text-foreground">
                <span className="w-4 h-4 rounded-full bg-success text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{k + 1}</span>
                <span>{st}</span>
              </li>
            ))}
          </ol>
          <p className="text-[11px] text-muted-foreground mt-2">{t("esh.who")}</p>
          <a href="tel:14434" className="flex items-center gap-1.5 text-[11px] font-bold text-primary mt-2">
            <Phone className="h-3.5 w-3.5" /> {t("esh.helpline")}
          </a>
        </div>
      )}

      <div className="flex gap-2 mt-3">
        {open ? (
          <a href={ESHRAM_URL} target="_blank" rel="noopener noreferrer"
            onClick={() => track("eshram_link_open")}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-success text-white text-xs font-bold">
            {t("esh.open")} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : (
          <button onClick={() => { setOpen(true); track("eshram_howto"); }}
            className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-success text-white text-xs font-bold">
            {t("esh.how")} <ChevronDown className="h-3.5 w-3.5" />
          </button>
        )}
        <button onClick={() => done("have")}
          className="px-3 py-2.5 rounded-xl bg-muted text-foreground text-xs font-bold">
          {t("esh.have")}
        </button>
      </div>
    </div>
  );
}
