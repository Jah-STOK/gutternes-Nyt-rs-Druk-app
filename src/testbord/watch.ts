/** Finds problems on the test table: pure rules over what the phones show, so they can be unit tested. */
export interface PhoneView {
  seat: number;
  auto: boolean;
  /** Room this phone is in ('' = start screen). */
  room: string;
  /** The room's round number. */
  round: number | null;
  /** Everything on screen, without the clock. */
  text: string;
  toast: string;
}

export interface Problem { kind: string; message: string; seat?: number }

/** How long something must be wrong before it counts (normal delays between phones are 1–3 s). */
export const OUT_OF_SYNC_MS = 12_000;
export const ALL_READY_MS = 12_000;
export const BLANK_MS = 10_000;
export const LONELY_MS = 30_000;
export const STILL_MS = 90_000;
/** The same tap on an unchanged screen this many times = the button does nothing. */
export const DEAD_TAPS = 4;
/** …and over at least this long, so quick taps during one slow save don't count. */
export const DEAD_MS = 8000;

export function screenText(raw: string): string {
  return raw.replace(/⏳[^\n]*/g, '').replace(/\s+/g, ' ').trim();
}

/** `shown` is the screen's data-round; the card number in the text is lower than the round after a mini-game. */
export function roundOf(text: string, shown?: string | null): number | null {
  const m = text.match(/\b(?:Kort|Runde) (\d+)/i);
  if (m) return Number(shown ?? m[1]);
  return Number(shown) || null; // mini-games show no number
}

/** Remembers since when each condition has held; a condition that stops holding is forgotten. */
export function createWatcher(): { check(phones: PhoneView[], target: string, now: number): Problem[]; tap(seat: number, key: string, text: string, now: number): Problem | null } {
  const since = new Map<string, number>();
  const taps = new Map<number, { key: string; text: string; n: number; at: number; told: boolean }>();
  let still = { sig: '', at: 0 };

  return {
    check(phones, target, now) {
      const out: Problem[] = [];
      const seen = new Set<string>();
      const held = (key: string, ms: number): boolean => {
        seen.add(key);
        if (!since.has(key)) since.set(key, now);
        return now - since.get(key)! >= ms;
      };

      for (const p of phones) {
        if (!p.text && held(`blank:${p.seat}`, BLANK_MS)) out.push({ kind: 'tom-skaerm', seat: p.seat, message: `Telefon ${p.seat} viser en tom skærm` });
        if (p.toast) { seen.add('toast'); out.push({ kind: 'fejlbesked', seat: p.seat, message: `Appen viste fejlen: ${p.toast}` }); }
        if (target && p.auto && p.seat !== 1 && p.room !== target && p.text && held(`lonely:${p.seat}`, LONELY_MS)) {
          out.push({ kind: 'kan-ikke-deltage', seat: p.seat, message: `Bot ${p.seat} kan ikke komme ind i rummet` });
        }
        const m = p.text.match(/Klar: (\d+)\/(\d+)/);
        if (m && m[1] === m[2] && m[1] !== '0' && held(`ready:${p.seat}:${p.round}`, ALL_READY_MS)) {
          out.push({ kind: 'gaar-ikke-videre', seat: p.seat, message: 'Alle er klar, men spillet går ikke videre' });
        }
      }

      const inRoom = phones.filter((p) => p.room && p.round !== null);
      const rooms = new Map<string, PhoneView[]>();
      for (const p of inRoom) rooms.set(p.room, [...(rooms.get(p.room) ?? []), p]);
      for (const [room, ps] of rooms) {
        const top = Math.max(...ps.map((p) => p.round!));
        for (const p of ps) {
          if (p.round! < top && held(`sync:${room}:${p.seat}:${p.round}`, OUT_OF_SYNC_MS)) {
            out.push({ kind: 'ude-af-trit', seat: p.seat, message: `Telefon ${p.seat} hænger på runde ${p.round}, mens andre er på ${top}` });
          }
        }
      }

      // Only when every phone is a bot: a person thinking is not a problem.
      const allAuto = phones.length > 0 && phones.every((p) => p.auto && p.room);
      const sig = allAuto ? phones.map((p) => p.text).join('|') : '';
      if (sig !== still.sig) still = { sig, at: now };
      else if (sig && now - still.at >= STILL_MS) out.push({ kind: 'gaaet-i-staa', message: 'Alle er på autopilot, men intet er sket i 90 sekunder' });

      for (const k of since.keys()) if (!seen.has(k)) since.delete(k);
      return out;
    },

    tap(seat, key, text, now) {
      // Re-voting while waiting for others and repeated flips are normal.
      if (/^(opt:|flip|giv\+|join|create)/.test(key)) return null;
      const t = taps.get(seat);
      const same = !!t && t.key === key && t.text === text;
      const n = same ? t.n + 1 : 1;
      const at = same ? t.at : now;
      const dead = n >= DEAD_TAPS && now - at >= DEAD_MS && !(same && t.told);
      taps.set(seat, { key, text, n, at, told: dead || (same && t.told) });
      return dead ? { kind: 'knap-virker-ikke', seat, message: `Knappen reagerer ikke, selv om botten har trykket ${n} gange (${key.replace(/^big:/, '')})` } : null;
    },
  };
}
