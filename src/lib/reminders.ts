// Daily "log today's earnings" reminder (Android app only). Uses local notifications,
// so nothing is sent through a server. Timing is approximate (no exact-alarm permission).
import { Capacitor } from "@capacitor/core";
import { t } from "./i18n";
import { track } from "./track";

const KEY = "rozanapay_reminder_v1";
const NOTIF_ID = 1001;
export const DEFAULT_HOUR = 20; // 8 pm

export interface ReminderState {
  enabled: boolean;
  hour: number;
  dismissed: boolean; // user closed the dashboard suggestion
}

export const remindersSupported = () => Capacitor.isNativePlatform();

export function getReminder(): ReminderState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { enabled: !!s.enabled, hour: Number.isInteger(s.hour) ? s.hour : DEFAULT_HOUR, dismissed: !!s.dismissed };
  } catch {
    return { enabled: false, hour: DEFAULT_HOUR, dismissed: false };
  }
}

function save(s: ReminderState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function dismissReminderTip() {
  save({ ...getReminder(), dismissed: true });
}

/** Turn the daily reminder on. Returns "on", "denied" (no notification permission) or "unsupported". */
export async function enableReminder(hour = DEFAULT_HOUR): Promise<"on" | "denied" | "unsupported"> {
  if (!remindersSupported()) return "unsupported";
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted") perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") {
    track("reminder_denied");
    return "denied";
  }
  await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] }).catch(() => {});
  await LocalNotifications.schedule({
    notifications: [{
      id: NOTIF_ID,
      title: t("rem.notifTitle"),
      body: t("rem.notifBody"),
      schedule: { on: { hour, minute: 0 }, allowWhileIdle: true },
      extra: { route: "/income" },
    }],
  });
  save({ ...getReminder(), enabled: true, hour });
  track("reminder_on", { hour });
  return "on";
}

export async function disableReminder() {
  if (remindersSupported()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] }).catch(() => {});
  }
  save({ ...getReminder(), enabled: false });
  track("reminder_off");
}

/** Re-schedule after a language switch so the reminder text matches the app language. */
export async function refreshReminderText() {
  const r = getReminder();
  if (r.enabled && remindersSupported()) await enableReminder(r.hour).catch(() => {});
}

/** Tapping the reminder opens the Add Income screen. Call once at app start. */
export async function listenForReminderTaps(go: (path: string) => void) {
  if (!remindersSupported()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const route = (a.notification.extra as { route?: string } | undefined)?.route;
    if (route) go(route);
  });
}
