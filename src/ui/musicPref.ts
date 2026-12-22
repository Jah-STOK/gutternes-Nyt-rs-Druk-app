import { seatKey } from '../seat';

/** Waiting-music preference: 'auto' = on for the host's phone only (so 20 phones don't all play), 'on' / 'off' = this phone's own choice. */
export type MusicPref = 'auto' | 'on' | 'off';

export const MUSIC_KEY = seatKey('gn_music');

export function getMusicPref(): MusicPref {
  try {
    const v = localStorage.getItem(MUSIC_KEY);
    return v === 'on' || v === 'off' ? v : 'auto';
  } catch { return 'auto'; }
}

export function setMusicPref(p: MusicPref): void {
  try { localStorage.setItem(MUSIC_KEY, p); } catch { /* storage blocked: not remembered */ }
}

/** Should this phone play music right now? */
export function musicWanted(pref: MusicPref, host: boolean): boolean {
  return pref === 'on' || (pref === 'auto' && host);
}

/** Next state when tapping the toggle: auto -> on -> off -> auto. */
export function nextMusicPref(p: MusicPref): MusicPref {
  return p === 'auto' ? 'on' : p === 'on' ? 'off' : 'auto';
}
