// Decides when a screen must say "could not load" instead of looking empty (₹0 / "no data").
import { isNetworkError } from "./outbox.ts";

/** The person's own records. Other queries (coins, score history…) must not raise the alarm. */
const RECORDS = ["income", "expenses", "savings", "transactions", "loans", "notifications"];

interface QueryLike {
  queryKey: readonly unknown[];
  state: { data: unknown; status: string; error: unknown };
}

export function loadProblem(active: QueryLike[]): "net" | "server" | null {
  const failed = active.filter((q) => RECORDS.includes(String(q.queryKey[0])) && q.state.data === undefined && q.state.status === "error");
  if (!failed.length) return null;
  return failed.some((q) => isNetworkError(q.state.error)) ? "net" : "server";
}

/** A part of the app could not be downloaded: no signal, or a new version replaced the old files. */
export function isChunkError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message ?? err ?? "");
  return /dynamically imported module|importing a module script failed|error loading dynamically|module script|unable to preload css/i.test(msg);
}
