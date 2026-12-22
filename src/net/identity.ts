import { isNativeApp } from '../native';
import { seatKey } from '../seat';

const ID_KEY = seatKey('gn_player_id');
const ROOM_KEY = seatKey('gn_last_room');

function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

export function getPlayerId(): string {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = uuid();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

/** Room code lives in sessionStorage: it survives backgrounding but is forgotten when the tab/app is really closed. */
const mem = new Map<string, string>();
const session = {
  get: (k: string): string | null => {
    try { return sessionStorage.getItem(k); } catch { return mem.get(k) ?? null; }
  },
  set: (k: string, v: string): void => {
    try { sessionStorage.setItem(k, v); } catch { mem.set(k, v); }
  },
  del: (k: string): void => {
    try { sessionStorage.removeItem(k); } catch { mem.delete(k); }
  },
};
const CLOSED_KEY = seatKey('gn_closed_room');

/** Old versions kept the room in localStorage: forget it, never auto-rejoin from it. */
function dropLegacyRoom(): void {
  try { localStorage.removeItem(ROOM_KEY); } catch { /* ignore */ }
}

export function getLastRoom(): string | null {
  dropLegacyRoom();
  return session.get(ROOM_KEY);
}

/**
 * Native app only: Android may kill the WebView in the background, which wipes sessionStorage. A copy with a
 * timestamp (refreshed by the heartbeat) lets boot rejoin if the app was gone for less than 10 minutes.
 */
const NATIVE_KEY = 'gn_native_room';
export const NATIVE_REJOIN_MS = 10 * 60_000;

function readNative(): { code: string; at: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(NATIVE_KEY) ?? 'null') as { code?: unknown; at?: unknown } | null;
    return v && typeof v.code === 'string' && typeof v.at === 'number' ? { code: v.code, at: v.at } : null;
  } catch {
    return null;
  }
}

function writeNative(code: string): void {
  try { localStorage.setItem(NATIVE_KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* ignore */ }
}

export function getNativeRoom(): string | null {
  if (!isNativeApp()) return null;
  const v = readNative();
  return v && Date.now() - v.at < NATIVE_REJOIN_MS ? v.code : null;
}

/** Heartbeat: still in the room. */
export function touchNativeRoom(): void {
  if (!isNativeApp()) return;
  const v = readNative();
  if (v) writeNative(v.code);
}

export function setLastRoom(code: string): void {
  dropLegacyRoom();
  session.set(ROOM_KEY, code);
  if (isNativeApp()) writeNative(code);
}

export function clearLastRoom(): void {
  dropLegacyRoom();
  session.del(ROOM_KEY);
  if (isNativeApp()) {
    try { localStorage.removeItem(NATIVE_KEY); } catch { /* ignore */ }
  }
}

/**
 * pagehide(persisted=false) clears the room but remembers it here, because a reload fires the same event:
 * boot rejoins when the page was reloaded, otherwise only prefills the code (see takeClosedRoom).
 */
export function markRoomClosed(code: string): void {
  session.set(CLOSED_KEY, code);
  session.del(ROOM_KEY);
}

/** Returns (and forgets) the room the page was closed in, or null. The caller decides on reload vs. fresh open. */
export function takeClosedRoom(): string | null {
  const c = session.get(CLOSED_KEY);
  session.del(CLOSED_KEY);
  return c;
}
