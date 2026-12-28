// The floating mic (Android) opens the app with in.rozanapay.app://speak. The request waits here
// until a signed-in screen (MobileLayout) is ready to show the speak sheet.
export const SPEAK_EVENT = "rozanapay:speak";
const MAX_WAIT_MS = 2 * 60 * 1000; // e.g. the app is still starting; older requests are dropped

let askedAt: number | null = null;

export const isSpeakUrl = (url: string) => /^in\.rozanapay\.app:\/\/speak\/?$/.test(url);

export function requestSpeak(now = Date.now()): void {
  askedAt = now;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SPEAK_EVENT));
}

/** True once per request. */
export function takeSpeakRequest(now = Date.now()): boolean {
  const ok = askedAt !== null && now - askedAt <= MAX_WAIT_MS;
  askedAt = null;
  return ok;
}
