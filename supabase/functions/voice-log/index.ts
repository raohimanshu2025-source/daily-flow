// Voice / free-text / screenshot logging: "आज डिलीवरी से 650 कमाए" -> { kind: "income", amount: 650, source: "Delivery" }.
// Returns a DRAFT only — the app shows it and the user taps Save. Nothing is written here.
// Uses Google Gemini directly (audio understanding). Secrets: AI_API_KEY (Gemini key),
// optional VOICE_MODEL / VOICE_FALLBACK_MODEL.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_AUDIO_B64 = 2_000_000; // ~1.5 MB of audio ≈ 1–2 minutes of speech; we ask for ≤ 15 s
const MAX_TEXT = 300;
const MAX_IMAGE_B64 = 4_000_000; // the app sends a JPEG shrunk to ≤ 2000 px
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "audio/webm", "audio/ogg": "audio/ogg", "audio/mp4": "audio/m4a", "audio/m4a": "audio/m4a",
  "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mp3", "audio/wav": "audio/wav", "audio/aac": "audio/aac",
};
const EXPENSE_CATEGORIES = ["food", "transport", "rent", "medical", "education", "shopping", "utilities", "other"];

const PROMPT = `You help Indian daily-wage and gig workers record money in a finance app.
The user speaks or types ONE short entry, in Hindi, English or Hinglish. Examples:
- "aaj delivery se 650 kamaye" -> income 650 from Delivery
- "आज मज़दूरी के 800 रुपये मिले, UPI से" -> income 800 from Labour work, paid by upi
- "chai aur nashta 60" -> expense 60, category food
- "auto ka kiraya sau rupaye" -> expense 100, category transport
- "साढ़े छह सौ" means 650; "डेढ़ सौ" means 150; "हज़ार" means 1000.
Rules:
- kind is "income" for money earned/received, "expense" for money spent, "unknown" if unclear.
- amount is whole rupees (integer). If no amount is said, use 0 and kind "unknown".
- For income, source is the kind of work as a short English label with a capital first letter (e.g. Delivery, Driving, Labour work, Shop sales, Tips). Default "Work".
- platform is the gig app the money came from, only if the user names it or the screenshot shows it (e.g. Swiggy, Zomato, Blinkit, Zepto, Uber, Ola, Rapido, Porter, Urban Company, Amazon, Flipkart). Otherwise an empty string. Never guess an app.
- For expense, category must be one of: ${EXPENSE_CATEGORIES.join(", ")}; note is a few words describing it.
- payment_type is "upi" only if UPI/online/PhonePe/GPay/Paytm is mentioned, otherwise "cash".
- transcript is what the user said, in the language they said it.
If a picture is given instead, it is usually a screenshot of a payout/earnings screen from a gig app
(Swiggy, Zomato, Uber, Ola, Rapido, Zepto, Blinkit, Porter, Urban Company, etc.) or a UPI payment receipt:
- Earnings/payout/"received" screen -> income; amount is the main total earned or paid out shown; platform is the app name (e.g. Swiggy); source is the kind of work (Delivery for food/grocery apps, Driving for ride apps).
- UPI "paid to"/"sent" receipt -> expense; pick the closest category.
- If several totals are shown, use the biggest clearly labelled total for the period; if none is clear, use 0 and kind "unknown".
- transcript is a short neutral description such as "Swiggy weekly payout". Never copy names, phone numbers, UPI IDs or account numbers.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING", enum: ["income", "expense", "unknown"] },
    amount: { type: "INTEGER" },
    source: { type: "STRING" },
    category: { type: "STRING", enum: EXPENSE_CATEGORIES },
    note: { type: "STRING" },
    payment_type: { type: "STRING", enum: ["cash", "upi"] },
    transcript: { type: "STRING" },
    platform: { type: "STRING" },
  },
  required: ["kind", "amount", "transcript"],
};

// "Ask about my money" mode: only works out WHAT is asked. It never receives or returns amounts;
// the app adds up the person's own entries itself (src/lib/ask.ts).
const ASK_PROMPT = (today: string) => `A gig worker in India asks a question about their OWN money records in a finance app,
in Hindi, English or Hinglish. Today's date is ${today} (India time). Describe the question as JSON:
- transcript: what they said, in the language they said it.
- metric: "income" (earning, kamai), "expense" (spending, kharcha), "savings" (bachat, saved money), "summary" (income and spending together, hisaab), or "unknown" if it is not about their own money.
- period: today, yesterday, this_week, last_week, this_month, last_month, this_year, last_n_days, date, or none if no time is said.
- n_days: number of days for last_n_days, else 0.
- date: YYYY-MM-DD for period "date" (a past day), else "".
- platform: gig app named (Swiggy, Zomato, Blinkit, Zepto, Uber, Ola, Rapido, Porter, Urban Company, Amazon, Flipkart), else "".
- work: kind of work named (Delivery, Construction, Auto Driving, Shop Work, Painting), else "".
- category: spending category named, one of ${EXPENSE_CATEGORIES.join(", ")}, else "".
- compare: "previous" if they compare with an earlier period (more/less than last week, vs last month), else "none".
- top: "category" if they ask where they spent most, "app" if which app paid most, "work" if which work paid most, else "none".
Never invent numbers. Do not answer the question.`;

const ASK_SCHEMA = {
  type: "OBJECT",
  properties: {
    transcript: { type: "STRING" },
    metric: { type: "STRING", enum: ["income", "expense", "savings", "summary", "unknown"] },
    period: { type: "STRING", enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "last_n_days", "date", "none"] },
    n_days: { type: "INTEGER" },
    date: { type: "STRING" },
    platform: { type: "STRING" },
    work: { type: "STRING" },
    category: { type: "STRING" },
    compare: { type: "STRING", enum: ["previous", "none"] },
    top: { type: "STRING", enum: ["category", "app", "work", "none"] },
  },
  required: ["transcript", "metric", "period"],
};
const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

// CORS: only RozanaPay's own web addresses and the Android app may call this from a browser.
// (Every call still needs a valid sign-in token; this just stops other websites using it.)
const ALLOWED_ORIGINS = [
  "https://rozanapay.app",
  "https://www.rozanapay.app",
  "https://rozanapay.shalurao321.workers.dev",
  "https://localhost", // Android app (Capacitor)
  "http://localhost:8080", // local development
];
function withCors(req: Request, res: Response): Response {
  const origin = req.headers.get("Origin") ?? "";
  const headers = new Headers(res.headers);
  headers.set("Access-Control-Allow-Origin", ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]);
  headers.set("Vary", "Origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Sign in required" }, 401);
    const { data: quotaOk } = await sb.rpc("use_ai_quota", { _fn: "voice-log" });
    if (quotaOk !== true) return json({ error: "BUSY" }, 429);

    const apiKey = Deno.env.get("AI_API_KEY");
    if (!apiKey) return json({ error: "NOT_CONFIGURED" }, 503);

    const body = await req.json().catch(() => ({}));
    const askMode = body?.mode === "ask";
    const parts: unknown[] = [{ text: askMode ? ASK_PROMPT(istToday()) : PROMPT }];
    if (askMode && typeof body?.image === "string") return json({ error: "EMPTY" }, 400);
    if (typeof body?.audio === "string" && body.audio.length > 0) {
      if (body.audio.length > MAX_AUDIO_B64) return json({ error: "TOO_LONG" }, 413);
      const base = String(body.mimeType ?? "").split(";")[0].trim().toLowerCase();
      const mime = AUDIO_TYPES[base];
      if (!mime) return json({ error: "UNSUPPORTED_AUDIO" }, 415);
      parts.push({ text: "The user's voice message:" }, { inlineData: { mimeType: mime, data: body.audio } });
    } else if (typeof body?.image === "string" && body.image.length > 0) {
      if (body.image.length > MAX_IMAGE_B64) return json({ error: "TOO_LONG" }, 413);
      const mime = String(body.mimeType ?? "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.includes(mime)) return json({ error: "UNSUPPORTED_IMAGE" }, 415);
      parts.push({ text: "The user's screenshot:" }, { inlineData: { mimeType: mime, data: body.image } });
    } else if (typeof body?.text === "string" && body.text.trim()) {
      parts.push({ text: `The user typed: """${body.text.trim().slice(0, MAX_TEXT)}"""` });
    } else {
      return json({ error: "EMPTY" }, 400);
    }

    // Gemini can be very slow at times (the bigger model often takes 15 s+ on audio).
    // Try the fast "lite" model first, then the bigger one, then lite again; each call has
    // its own time limit and the whole thing stops well before the platform's wall-clock limit.
    const fast = Deno.env.get("VOICE_FALLBACK_MODEL") ?? "gemini-3.5-flash-lite";
    const big = Deno.env.get("VOICE_MODEL") ?? "gemini-3.8-flash";
    const deadline = Date.now() + 60_000;
    const perCall = [20_000, 25_000, 15_000];
    let useThinkingConfig = true;
    let res: Response | null = null;
    let lastStatus = 0;
    const models = [fast, big, fast];
    for (let attempt = 0; attempt < models.length; attempt++) {
      const model = models[attempt];
      const remaining = deadline - Date.now();
      if (remaining < 3_000) break;
      const generationConfig: Record<string, unknown> = { responseMimeType: "application/json", responseSchema: askMode ? ASK_SCHEMA : SCHEMA, temperature: 0 };
      if (useThinkingConfig) generationConfig.thinkingConfig = { thinkingLevel: "low" };
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
          signal: AbortSignal.timeout(Math.min(perCall[attempt], remaining)),
        });
      } catch (e) {
        console.error("voice-log AI timeout/network:", model, String(e));
        res = null; lastStatus = 504;
        continue;
      }
      if (res.ok) break;
      lastStatus = res.status;
      const errText = await res.text();
      console.error("voice-log AI error:", model, res.status, errText.slice(0, 300));
      // Older models reject thinkingConfig: try again without it.
      if (res.status === 400 && useThinkingConfig && /thinking/i.test(errText)) { useThinkingConfig = false; res = null; attempt--; continue; }
      if (![429, 500, 503, 504].includes(res.status)) break;
      res = null;
    }
    if (!res || !res.ok) {
      return json({ error: [429, 503, 504].includes(lastStatus) ? "BUSY" : "AI_ERROR" }, 502);
    }

    const out = await res.json();
    const raw = out?.candidates?.[0]?.content?.parts?.find((p: any) => typeof p.text === "string")?.text ?? "{}";
    let d: any;
    try { d = JSON.parse(raw); } catch { d = {}; }

    if (askMode) {
      const pick = (v: unknown, allowed: string[], dflt: string) => (allowed.includes(String(v)) ? String(v) : dflt);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(d.date ?? "")) ? String(d.date) : "";
      return json({
        transcript: String(d.transcript || "").slice(0, 300),
        metric: pick(d.metric, ["income", "expense", "savings", "summary"], "unknown"),
        period: pick(d.period, ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_year", "last_n_days", "date"], "none"),
        n_days: Math.max(0, Math.min(366, Math.round(Number(d.n_days) || 0))),
        date,
        platform: String(d.platform || "").replace(/\s+/g, " ").trim().slice(0, 30),
        work: String(d.work || "").slice(0, 30),
        category: EXPENSE_CATEGORIES.includes(d.category) ? d.category : "",
        compare: d.compare === "previous" ? "previous" : "none",
        top: pick(d.top, ["category", "app", "work"], "none"),
      });
    }

    // Never trust the model blindly: clamp and validate everything.
    const amount = Math.max(0, Math.min(100000, Math.round(Number(d.amount) || 0)));
    let kind = ["income", "expense"].includes(d.kind) ? d.kind : "unknown";
    if (amount <= 0) kind = "unknown";
    return json({
      kind,
      amount,
      source: String(d.source || "Work").slice(0, 60),
      category: EXPENSE_CATEGORIES.includes(d.category) ? d.category : "other",
      note: String(d.note || "").slice(0, 120),
      payment_type: d.payment_type === "upi" ? "upi" : "cash",
      transcript: String(d.transcript || "").slice(0, 300),
      platform: String(d.platform || "").replace(/\s+/g, " ").trim().slice(0, 30),
    });
  } catch (e) {
    console.error("voice-log error:", e);
    return json({ error: "AI_ERROR" }, 500);
  }
};

Deno.serve(async (req) => withCors(req, await handler(req)));
