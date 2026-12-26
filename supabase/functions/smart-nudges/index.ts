import { createClient } from "npm:@supabase/supabase-js@2";
// AI: any OpenAI-compatible API. Secrets: AI_API_KEY (required), AI_BASE_URL, AI_MODEL (optional).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: quotaOk } = await supabase.rpc("use_ai_quota", { _fn: "smart-nudges" });
    if (quotaOk !== true) {
      return new Response(JSON.stringify({ error: "Smart nudges are busy right now. Please try again in a minute." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let persist = false;
    if (req.method === "POST") {
      try {
        const body = await req.json();
        persist = body?.persist === true;
      } catch { /* no body */ }
    }

    // Fetch user data
    const [incomeRes, expenseRes, savingsRes, loansRes, profileRes] = await Promise.all([
      supabase.from('income_logs').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(30),
      supabase.from('expenses').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(30),
      supabase.from('savings_goals').select('*').eq('user_id', user.id),
      supabase.from('loans').select('*').eq('user_id', user.id),
      supabase.from('profiles').select('*').eq('user_id', user.id).single(),
    ]);

    const userData = {
      income: incomeRes.data || [],
      expenses: expenseRes.data || [],
      savings: savingsRes.data || [],
      loans: loansRes.data || [],
      profile: profileRes.data,
    };

    const AI_API_KEY = Deno.env.get("AI_API_KEY");
    if (!AI_API_KEY) {
      return new Response(JSON.stringify({ error: "Smart nudges aren't set up yet. Please try again later." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const AI_BASE_URL = Deno.env.get("AI_BASE_URL") ?? "https://generativelanguage.googleapis.com/v1beta/openai";
    const AI_MODEL = Deno.env.get("AI_MODEL") ?? "gemini-3.8-flash";

    const totalIncome = userData.income.reduce((s: number, i: any) => s + i.amount, 0);
    const totalExpenses = userData.expenses.reduce((s: number, e: any) => s + e.amount, 0);
    const totalSavings = userData.savings.reduce((s: number, g: any) => s + g.current_amount, 0);
    const activeLoans = userData.loans.filter((l: any) => ['disbursed', 'active', 'overdue'].includes(l.status));

    const prompt = `Analyze this Indian daily wage worker's financial data and give exactly 5 personalized, actionable financial nudges. Each nudge should be specific to their data.

User profile: ${userData.profile?.occupation || 'Worker'}, ${userData.profile?.city || 'India'}
Last 30 days income: ₹${totalIncome} from ${userData.income.length} entries
Last 30 days expenses: ₹${totalExpenses} from ${userData.expenses.length} entries  
Top expense categories: ${[...new Set(userData.expenses.map((e: any) => e.category))].join(', ') || 'None'}
Savings goals: ${userData.savings.length} goals, ₹${totalSavings} saved
Active loans: ${activeLoans.length}, total ₹${activeLoans.reduce((s: number, l: any) => s + l.amount, 0)}
Credit score: ${userData.profile?.credit_score || 300}

Return JSON array with exactly 5 nudges.`;

    const AI_FALLBACK = Deno.env.get("AI_FALLBACK_MODEL") ?? "gemini-3.5-flash-lite";
    const callModel = (model: string, limitMs: number) => fetch(`${AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You are a financial advisor for Indian daily wage workers. Return ONLY valid JSON." },
          { role: "user", content: prompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_nudges",
            description: "Return personalized financial nudges",
            parameters: {
              type: "object",
              properties: {
                nudges: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      message: { type: "string" },
                      type: { type: "string", enum: ["tip", "alert", "goal", "reward"] },
                      emoji: { type: "string" },
                      action_label: { type: "string" },
                      action_route: { type: "string" },
                    },
                    required: ["title", "message", "type", "emoji"],
                  },
                },
              },
              required: ["nudges"],
            },
          },
        }],
        tool_choice: "required",
      }),
      signal: AbortSignal.timeout(limitMs),
    });
    // Retry busy or slow providers once, then fall back to a lighter model.
    // Each try has its own time limit (about 57 s in total), so nobody waits forever.
    const attempts = [AI_MODEL, AI_MODEL, AI_FALLBACK];
    const limitMs = [25_000, 15_000, 15_000];
    let response: Response | null = null;
    let aiData: any = null;
    for (let i = 0; i < attempts.length; i++) {
      try {
        response = await callModel(attempts[i], limitMs[i]);
        if (response.ok) { aiData = await response.json(); break; }
      } catch (e) {
        console.error("smart-nudges AI timeout/network:", attempts[i], String(e));
        response = null;
        continue;
      }
      if (![429, 500, 503].includes(response.status) || i === attempts.length - 1) break;
      console.warn(`AI provider busy (${response.status}) on ${attempts[i]}; retrying`);
      await response.body?.cancel();
      await new Promise((r) => setTimeout(r, 800));
    }

    if (!response) {
      return new Response(JSON.stringify({ error: "Smart nudges are busy right now. Please try again in a minute." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!response.ok) {
      const status = response.status;
      if (status === 429 || status === 503) return new Response(JSON.stringify({ error: "Smart nudges are busy right now. Please try again in a minute." }), { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (status === 402) return new Response(JSON.stringify({ error: "Credits exhausted" }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      console.error("AI provider error:", status, await response.text());
      throw new Error("AI request failed");
    }

    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    let nudges = [];
    if (toolCall) {
      nudges = JSON.parse(toolCall.function.arguments).nudges;
    }

    let persisted = 0;
    if (persist && Array.isArray(nudges) && nudges.length > 0) {
      const admin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );
      const rows = nudges.slice(0, 5).map((n: any) => ({
        user_id: user.id,
        title: String(n.title || "Smart tip").slice(0, 120),
        message: String(n.message || "").slice(0, 500),
        type: n.type === "alert" ? "reminder" : n.type === "goal" ? "milestone" : n.type === "reward" ? "reward" : "tip",
        icon: String(n.emoji || "💡").slice(0, 8),
        read: false,
      }));
      const { error: insErr, data: insData } = await admin.from("notifications").insert(rows).select("id");
      if (insErr) console.error("persist notifications error:", insErr);
      else persisted = insData?.length ?? 0;
    }

    return new Response(JSON.stringify({ nudges, persisted }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("smart-nudges error:", e);
    return new Response(JSON.stringify({ error: "Smart nudges are not available right now." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
};

Deno.serve(async (req) => withCors(req, await handler(req)));
