// Partner NBFC integration — NOT CONNECTED.
// RozanaPay has no signed lending partner yet, so this endpoint refuses every action.
// The earlier stub "disbursed" loans with a made-up partner reference using the service role,
// which skipped the two-person rule and the lending switch and told borrowers a partner had paid them.
// When a real RBI-regulated partner is signed, rebuild this against their sandbox:
//   - verify the caller is an admin AND call disburse_loan as the caller (not the service role),
//   - respect app_settings.lending_enabled,
//   - post ledger entries only from the partner's confirmed response/webhook.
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
  return new Response(
    JSON.stringify({ ok: false, error: "No lending partner is connected yet." }),
    { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
};

Deno.serve(async (req) => withCors(req, await handler(req)));
