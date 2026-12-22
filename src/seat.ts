/**
 * Test table only (test.html): each phone frame loads the app with ?seat=N. Same-origin frames share
 * localStorage and sessionStorage, so every stored key gets the seat as a suffix and each frame is its own player.
 * Without ?seat the keys are unchanged, so real phones behave exactly as before.
 */
function readSeat(): string {
  try {
    const s = new URLSearchParams(globalThis.location?.search ?? '').get('seat') ?? '';
    return /^([1-9]|1\d|20)$/.test(s) ? s : '';
  } catch { return ''; }
}

export const SEAT = readSeat();

export function seatKey(key: string): string {
  return SEAT ? `${key}@${SEAT}` : key;
}
