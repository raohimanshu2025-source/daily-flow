// Offline saving: income and expense entries made without internet are kept on the
// phone (localStorage) and sent to the server when the connection comes back.
// Each entry carries its own id, so sending it twice can never create a duplicate.

export type OutboxKind = "income" | "expense";

export interface OutboxEntry {
  id: string; // also used as the row id on the server (idempotent retry)
  txId: string; // id for the matching transactions row
  kind: OutboxKind;
  userId: string;
  date: string; // ISO time the entry was made (kept when sent later)
  createdAt: string;
  via: "tap" | "voice" | "text" | "photo";
  payload: Record<string, unknown>;
}

const KEY = "rozanapay_outbox_v1";

function read(): OutboxEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list: OutboxEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: nothing more we can do */
  }
}

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}


export function newIds() {
  return { id: uuid(), txId: uuid() };
}

export const outbox = {
  all: read,
  forUser: (userId: string | undefined, kind?: OutboxKind) =>
    read().filter((e) => e.userId === userId && (!kind || e.kind === kind)),
  add(entry: Omit<OutboxEntry, "createdAt">) {
    const list = read();
    if (!list.some((e) => e.id === entry.id)) list.push({ ...entry, createdAt: new Date().toISOString() });
    write(list);
    window.dispatchEvent(new Event("rozanapay-outbox"));
  },
  remove(id: string) {
    write(read().filter((e) => e.id !== id));
    window.dispatchEvent(new Event("rozanapay-outbox"));
  },
};

/** True when a Supabase/fetch error means "no connection" rather than "server said no". */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String((err as { message?: string })?.message ?? err ?? "");
  return /failed to fetch|network|load failed|fetch failed|timeout|ERR_INTERNET/i.test(msg);
}

/** Postgres "duplicate key": the row is already on the server, so the retry succeeded earlier. */
export function isDuplicate(err: unknown): boolean {
  return (err as { code?: string })?.code === "23505";
}
