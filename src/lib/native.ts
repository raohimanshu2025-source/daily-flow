import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { closeTopPopup } from './back-stack';
import { Browser } from '@capacitor/browser';
import { isSpeakUrl, requestSpeak } from './speak';
import { supabase } from '@/integrations/supabase/client';

export const isNative = () => Capacitor.isNativePlatform();
export const platform = () => Capacitor.getPlatform(); // 'ios' | 'android' | 'web'

/** Initialize native-only behaviors. Safe no-op on web. */
export async function initNative() {
  if (!isNative()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#2C6C61' });
  } catch {}
  try {
    await SplashScreen.hide({ fadeOutDuration: 300 });
  } catch {}

  // The floating mic opened the app (see src/lib/speak.ts).
  try {
    App.addListener('appUrlOpen', ({ url }) => { if (isSpeakUrl(url)) requestSpeak(); });
  } catch {}

  // Android hardware back button: close an open popup first; on Home (or the
  // welcome page) leave the app; otherwise go back one screen.
  try {
    App.addListener('backButton', ({ canGoBack }) => {
      if (closeTopPopup()) return;
      const p = window.location.pathname;
      if (!canGoBack || p === '/dashboard' || p === '/') App.exitApp();
      else window.history.back();
    });
  } catch {}
}

/**
 * Google sign-in on Android. Google refuses sign-in inside an app's built-in web view,
 * so the sign-in page opens in the phone's browser (Chrome Custom Tab) and Supabase sends
 * the person back to the app at in.rozanapay.app://login-callback with the session tokens.
 * The scheme is registered on MainActivity by .github/workflows/android.yml, and the URL
 * must be in Supabase Auth's redirect allow-list.
 */
export const NATIVE_AUTH_REDIRECT = 'in.rozanapay.app://login-callback';

export async function nativeGoogleSignIn(): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: NATIVE_AUTH_REDIRECT, skipBrowserRedirect: true },
  });
  if (error) return error.message;
  if (!data?.url) return 'no sign-in url';
  await Browser.open({ url: data.url, presentationStyle: 'popover' });
  return null;
}

/** Finishes a Google sign-in when the browser hands the person back to the app. */
export function listenForAuthRedirect(onSignedIn: () => void, onError: (msg: string) => void) {
  if (!isNative()) return;
  App.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(NATIVE_AUTH_REDIRECT)) return;
    try { await Browser.close(); } catch { /* already closed */ }
    // Tokens arrive in the #fragment (implicit flow) or as ?code= (PKCE); handle both.
    const u = new URL(url.replace(NATIVE_AUTH_REDIRECT, 'https://callback.local/'));
    const hash = new URLSearchParams(u.hash.replace(/^#/, ''));
    const errDesc = hash.get('error_description') || u.searchParams.get('error_description');
    if (errDesc) { onError(errDesc); return; }
    const access_token = hash.get('access_token');
    const refresh_token = hash.get('refresh_token');
    const code = u.searchParams.get('code');
    const { error } = access_token && refresh_token
      ? await supabase.auth.setSession({ access_token, refresh_token })
      : code
        ? await supabase.auth.exchangeCodeForSession(code)
        : { error: { message: 'missing tokens' } };
    if (error) onError(error.message);
    else onSignedIn();
  });
}

/** Light haptic tap on tap targets — safe on web (no-op). */
export async function tap() {
  if (!isNative()) return;
  try { await Haptics.impact({ style: ImpactStyle.Light }); } catch {}
}

/** Secure preference storage — uses Keychain (iOS) / EncryptedSharedPreferences (Android), localStorage on web. */
export const secureStore = {
  async get(key: string): Promise<string | null> {
    if (!isNative()) return localStorage.getItem(key);
    const { value } = await Preferences.get({ key });
    return value ?? null;
  },
  async set(key: string, value: string): Promise<void> {
    if (!isNative()) { localStorage.setItem(key, value); return; }
    await Preferences.set({ key, value });
  },
  async remove(key: string): Promise<void> {
    if (!isNative()) { localStorage.removeItem(key); return; }
    await Preferences.remove({ key });
  },
};