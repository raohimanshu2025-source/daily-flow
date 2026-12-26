import { isChunkError } from "./load-problem.ts";

const KEY = "rozanapay_reloaded_at";

/**
 * Loads a screen's file. When it is missing because a new version went live while the app was open,
 * the page reloads by itself, at most once a minute so it can never loop. Without internet it does
 * not reload; the error screen then offers "try again".
 */
export async function loadScreen<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (err) {
    if (!isChunkError(err) || navigator.onLine === false) throw err;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60_000) throw err;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      throw err; // already tried, or storage blocked (could loop)
    }
    window.location.reload();
    return new Promise<T>(() => { /* the page is reloading: keep showing the spinner */ });
  }
}
