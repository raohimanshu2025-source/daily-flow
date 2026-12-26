// The email address waiting for verification. Kept only for this browser tab (sessionStorage), so
// the "open your email" screen survives a reload when the person comes back from their mail app.
const KEY = "rozanapay_pending_email";

export function rememberPendingEmail(email: string | null): void {
  try {
    if (email) sessionStorage.setItem(KEY, email.trim());
    else sessionStorage.removeItem(KEY);
  } catch { /* storage blocked: the screen still works until reload */ }
}

export function pendingEmail(): string | null {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}
