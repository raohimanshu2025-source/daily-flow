/**
 * Where to send someone after login (?next=...). Only paths on this same site are allowed:
 * "/income" is fine; "//evil.com", "/\evil.com", "https://evil.com", "javascript:..." are refused.
 * Browsers treat a backslash like a slash, so "/\evil.com" would otherwise leave the site.
 */
export function safeNextPath(raw: string | null | undefined, origin = "https://rozanapay.app"): string | null {
  if (!raw || raw.length > 500) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex -- refusing control characters is the point
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return null;
  try {
    const u = new URL(raw, origin);
    if (u.origin !== new URL(origin).origin) return null;
    return u.pathname + u.search + u.hash;
  } catch {
    return null;
  }
}
