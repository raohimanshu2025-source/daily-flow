// Android only: a round RozanaPay mic that floats over other apps, off until the person turns it on.
// Native side: native-res/android/java/in/rozanapay/app/{FloatingMicPlugin,FloatingMicService}.java
import { Capacitor, registerPlugin } from "@capacitor/core";

export interface FloatingMicState { supported: boolean; on: boolean }
interface FloatingMicPlugin {
  status(): Promise<FloatingMicState>;
  /** allowed=false: Android's "display over other apps" page was opened; the mic starts on return. */
  turnOn(): Promise<{ allowed: boolean }>;
  turnOff(): Promise<void>;
}
const FloatingMic = registerPlugin<FloatingMicPlugin>("FloatingMic");
const CLOSED_KEY = "rozanapay_floatmic_closed";
const NONE: FloatingMicState = { supported: false, on: false };

export async function floatingMicStatus(): Promise<FloatingMicState> {
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("FloatingMic")) return NONE;
  try { return await FloatingMic.status(); } catch { return NONE; }
}
export const turnOnFloatingMic = () => FloatingMic.turnOn();
export const turnOffFloatingMic = () => FloatingMic.turnOff();

export function floatingMicTipClosed(): boolean {
  try { return !!localStorage.getItem(CLOSED_KEY); } catch { return false; }
}
export function closeFloatingMicTip(): void {
  try { localStorage.setItem(CLOSED_KEY, "1"); } catch { /* storage blocked */ }
}
