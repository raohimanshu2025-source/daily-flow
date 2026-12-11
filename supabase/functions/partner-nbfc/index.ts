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

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  return new Response(
    JSON.stringify({ ok: false, error: "No lending partner is connected yet." }),
    { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
