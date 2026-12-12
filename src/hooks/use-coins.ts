import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { t } from "@/lib/i18n";

// RozanaPay Coins: points for habits, NO cash value (see migration 20261212020000_rozanapay_coins.sql).
// The server decides every award; the app only reads the ledger and asks the server to check.

export type CoinRow = { id: number; reason: string; amount: number; created_at: string };
export type CoinReason = "lesson" | "eshram" | "check";

export function useCoins() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["coins", user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("coin_ledger")
        .select("id, reason, amount, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = (data ?? []) as CoinRow[];
      return { rows, balance: rows.reduce((s, r) => s + r.amount, 0) };
    },
  });
}

/** Ask the server to check and give coins (lesson / e-Shram / profile + KYC). Never throws. */
export async function claimCoins(reason: CoinReason, ref?: string) {
  try {
    await (supabase as any).rpc("claim_coins", { _reason: reason, _ref: ref ?? null });
  } catch {
    /* coins are a bonus; never block the user's action */
  }
}

/** Mounted once in MobileLayout: shows "+N coins" whenever the balance goes up. */
export function useCoinWatcher() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data } = useCoins();
  const prev = useRef<number | null>(null);

  // Profile/KYC coins: checked once per app session.
  useEffect(() => {
    if (!user) return;
    claimCoins("check").then(() => qc.invalidateQueries({ queryKey: ["coins"] }));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (data == null) return;
    if (prev.current != null && data.balance > prev.current) {
      toast.success(t("coins.earned").replace("{n}", String(data.balance - prev.current)));
    }
    prev.current = data.balance;
  }, [data?.balance]); // eslint-disable-line react-hooks/exhaustive-deps
}
