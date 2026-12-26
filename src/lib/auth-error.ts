// Turns sign-in / sign-up errors from Supabase Auth (always English) into one of our own
// Hindi + English messages. Returns the i18n key; the raw server text is never shown.
import { isNetworkError } from "./outbox.ts";

interface AuthErrorLike { code?: string; message?: string; status?: number; name?: string }

export function isEmailNotConfirmed(err: unknown): boolean {
  const e = (err ?? {}) as AuthErrorLike;
  return e.code === "email_not_confirmed" || /email not confirmed/i.test(e.message ?? "");
}

export function authErrorKey(err: unknown): string {
  const e = (err ?? {}) as AuthErrorLike;
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  if (isNetworkError(err) || e.name === "AuthRetryableFetchError") return "auth.err.net";
  if (code === "invalid_credentials" || msg.includes("invalid login")) return "auth.err.wrong";
  if (isEmailNotConfirmed(err)) return "auth.err.notConfirmed";
  if (code === "user_already_exists" || code === "email_exists" || msg.includes("already registered")) return "login.exists";
  if (code === "same_password" || msg.includes("different from the old")) return "auth.err.samePassword";
  if (code === "weak_password" || msg.startsWith("password should")) return "auth.err.weak";
  if (code.startsWith("over_") || e.status === 429 || msg.includes("rate limit") || msg.includes("for security purposes")) return "auth.err.tooMany";
  if (code === "captcha_failed" || msg.includes("captcha")) return "auth.err.captcha";
  if (code === "email_address_invalid" || code === "validation_failed" || msg.includes("validate email") || (msg.includes("email") && msg.includes("invalid"))) return "auth.err.email";
  return "auth.err.other";
}
