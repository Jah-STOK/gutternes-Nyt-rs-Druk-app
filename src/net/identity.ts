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

export function getLastRoom(): string | null {
  return localStorage.getItem(ROOM_KEY);
}

export function setLastRoom(code: string): void {
  localStorage.setItem(ROOM_KEY, code);
}

export function clearLastRoom(): void {
  localStorage.removeItem(ROOM_KEY);
}
