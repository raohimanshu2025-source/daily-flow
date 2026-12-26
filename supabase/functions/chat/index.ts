// RozanaPay AI assistant.
// Requires a signed-in user (their access token), so the AI key can't be used by strangers.
// Works with any OpenAI-compatible chat API. Defaults to Google Gemini's endpoint.
//   Secrets: AI_API_KEY (required), AI_BASE_URL (optional), AI_MODEL (optional)
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_MESSAGES = 20;
const MAX_CHARS_PER_MESSAGE = 2000;

const SYSTEM_PROMPT = `You are RozanaPay's AI financial assistant for daily wage workers and gig workers in India.
You speak Hindi and English naturally. Keep answers concise and actionable.
You help with:
- Understanding finances (income, expenses, savings)
- Tips for saving money on a daily income
- Explaining loan terms simply
- Budgeting advice for irregular income
- Explaining BNPL, insurance, gold investment in simple terms
Use emojis sparingly. Be warm, encouraging, and practical.
Format responses with markdown when helpful (bold, lists, etc).
Always address users respectfully. Use ₹ for currency.
You give general financial education, not personalised investment advice.`;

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
    // 1. Who is asking?
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return json({ error: "Please sign in to use the assistant." }, 401);
    const { data: quotaOk } = await supabase.rpc("use_ai_quota", { _fn: "chat" });
    if (quotaOk !== true) return json({ error: "You've sent a lot of messages. Please try again in an hour." }, 429);

    // 2. Validate input
    const body = await req.json().catch(() => null);
    const raw = Array.isArray(body?.messages) ? body.messages : null;
    if (!raw || raw.length === 0) return json({ error: "No message sent." }, 400);
    const messages = raw
      .slice(-MAX_MESSAGES)
      .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
      .map((m: any) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS_PER_MESSAGE) }));
    if (messages.length === 0) return json({ error: "No valid message sent." }, 400);

    // 3. Call the AI provider
    const apiKey = Deno.env.get("AI_API_KEY");
    if (!apiKey) return json({ error: "The assistant isn't set up yet. Please try again later." }, 503);
    const baseUrl = Deno.env.get("AI_BASE_URL") ?? "https://generativelanguage.googleapis.com/v1beta/openai";
    const primary = Deno.env.get("AI_MODEL") ?? "gemini-3.8-flash";
    const fallback = Deno.env.get("AI_FALLBACK_MODEL") ?? "gemini-3.5-flash-lite";

    // Busy (503) or rate-limited (429) providers are common on free tiers:
    // retry the main model once, then try a lighter fallback model.
    // Each try has its own time limit for the answer to START (about 47 s in total), so nobody
    // waits forever; the app itself gives up when a started answer goes silent (ChatBot.tsx).
    const attempts = [primary, primary, fallback];
    const startLimitMs = [20_000, 15_000, 10_000];
    let response: Response | null = null;
    let timedOut = false;
    for (let i = 0; i < attempts.length; i++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), startLimitMs[i]);
      try {
        response = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: attempts[i],
            messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
            stream: true,
          }),
          signal: ctrl.signal,
        });
      } catch (e) {
        console.error("chat AI timeout/network:", attempts[i], String(e));
        response = null; timedOut = true;
        continue;
      } finally {
        clearTimeout(timer); // the answer has started: let it stream
      }
      timedOut = false;
      if (response.ok || ![429, 500, 503].includes(response.status) || i === attempts.length - 1) break;
      console.warn(`AI provider busy (${response.status}) on ${attempts[i]}; retrying`);
      await response.body?.cancel();
      await new Promise((r) => setTimeout(r, 800));
    }

    if (!response || !response.ok) {
      const status = response?.status ?? 0;
      console.error("AI provider error:", status, response ? await response.text() : "no response");
      if (timedOut || status === 429 || status === 503) {
        return json({ error: "The assistant is busy right now. Please try again in a minute." }, 503);
      }
      return json({ error: "AI service unavailable" }, 502);
    }

    return new Response(response.body, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
  } catch (e) {
    console.error("chat error:", e);
    return json({ error: "Something went wrong" }, 500);
  }
};

Deno.serve(async (req) => withCors(req, await handler(req)));
