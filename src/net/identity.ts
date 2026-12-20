const ID_KEY = 'gn_player_id';
const ROOM_KEY = 'gn_last_room';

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
const CLOSED_KEY = 'gn_closed_room';

/** Old versions kept the room in localStorage: forget it, never auto-rejoin from it. */
function dropLegacyRoom(): void {
  try { localStorage.removeItem(ROOM_KEY); } catch { /* ignore */ }
}

export function getLastRoom(): string | null {
  dropLegacyRoom();
  return session.get(ROOM_KEY);
}

export function setLastRoom(code: string): void {
  dropLegacyRoom();
  session.set(ROOM_KEY, code);
}

export function clearLastRoom(): void {
  dropLegacyRoom();
  session.del(ROOM_KEY);
}

/**
 * pagehide(persisted=false) clears the room but remembers it here, because a reload fires the same event:
 * boot restores it only when the page was actually reloaded (see takeClosedRoom).
 */
export function markRoomClosed(code: string): void {
  session.set(CLOSED_KEY, code);
  session.del(ROOM_KEY);
}

/** Returns (and forgets) the room the page was closed in, if this load is a reload; else null. */
export function takeClosedRoom(isReload: boolean): string | null {
  const c = session.get(CLOSED_KEY);
  session.del(CLOSED_KEY);
  return isReload ? c : null;
}
