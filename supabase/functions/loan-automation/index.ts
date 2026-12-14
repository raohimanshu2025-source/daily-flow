// Loan automation: admin-only "run now" for the nightly loan charges.
// The real nightly run happens inside the database (pg_cron -> public.run_daily_loan_charges()),
// so this endpoint is only for an admin who wants to trigger it manually.
// Interest accrues only on disbursed loans; late fees are capped (see app_settings).
// Simulated UPI auto-debit was removed: real auto-debit must come from a payment gateway webhook.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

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
    const url = Deno.env.get("SUPABASE_URL")!;
    const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await asCaller.auth.getUser();
    if (!user) return json({ error: "Sign in required" }, 401);
    const { data: isAdmin } = await asCaller.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "Admin only" }, 403);

    const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await service.rpc("run_daily_loan_charges");
    if (error) throw error;
    return json({ ok: true, summary: data });
  } catch (e) {
    console.error("loan-automation error:", e);
    return json({ ok: false, error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
};

Deno.serve(async (req) => withCors(req, await handler(req)));
