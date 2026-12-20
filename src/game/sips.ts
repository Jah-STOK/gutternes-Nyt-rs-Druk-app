import type { AutoSettings } from './types';

/** Drinking intensity chosen by the host (settings.level). */
export type DrinkLevel = 'hygge' | 'normal' | 'doed';
export const DRINK_LEVELS: DrinkLevel[] = ['hygge', 'normal', 'doed'];
export const DRINK_LEVEL_LABEL: Record<DrinkLevel, string> = { hygge: 'Hyggedruk', normal: 'Normal', doed: 'Dødsdruk' };
export const MAX_SIPS = 10;

export function drinkLevel(s?: Pick<AutoSettings, 'level'>): DrinkLevel {
  return s?.level === 'hygge' || s?.level === 'doed' ? s.level : 'normal';
}

/** hygge ×0.5 rounded up (min 1), normal ×1, doed ×2; never more than 10 (a "bunder"). */
export function scaleSips(n: number, level: DrinkLevel): number {
  const k = level === 'hygge' ? Math.ceil(n / 2) : level === 'doed' ? n * 2 : n;
  return Math.min(MAX_SIPS, Math.max(1, k));
}

/** "3 tår", "1 tår", or "BUNDER (10 tår)" for the maximum. */
export function sipsLabel(sips: number): string {
  if (sips >= MAX_SIPS) return `BUNDER (${MAX_SIPS} tår)`;
  return `${sips} tår`;
}

/** Scaled amount as display text. */
export function sips(n: number, level: DrinkLevel): string {
  return sipsLabel(scaleSips(n, level));
}

/** Display-time rewrite of "N tår" inside static texts (stored texts stay untouched). */
export function scaleText(text: string, level: DrinkLevel): string {
  if (level === 'normal') return text;
  return text.replace(/(\d+) tår/g, (_m, n: string) => sipsLabel(scaleSips(Number(n), level)));
}

/** Chance of a bunder (10) from the spiller card per level. */
export const BUNDER_CHANCE: Record<DrinkLevel, number> = { hygge: 0, normal: 0.05, doed: 0.12 };

/** Final sips for a spiller card: 1–5 mostly, 6–9 sometimes, 10 rare, scaled by level (only a rolled 10 reaches 10). */
export function rollSpillerSips(level: DrinkLevel, rng: () => number): number {
  if (rng() < BUNDER_CHANCE[level]) return MAX_SIPS;
  const base = rng() < 0.8 ? 1 + Math.floor(rng() * 5) : 6 + Math.floor(rng() * 4);
  return Math.min(MAX_SIPS - 1, scaleSips(base, level));
}

/** Cards a player must wait before getting another bunder. */
export const BUNDER_GAP = 10;

export function canBunder(lastBunder: Record<string, number> | undefined, playerId: string, card: number): boolean {
  const last = lastBunder?.[playerId];
  return last === undefined || card - last >= BUNDER_GAP;
}
