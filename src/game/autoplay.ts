import type { AutoSettings, GameState, Player } from './types';
import { IMPLEMENTED, minPlayers } from './games/framework';
import type { GameKind } from './games/types';
import { cardCount } from './logic';

type Rng = () => number;

export const LEVELS = ['fra', 'sjaeldent', 'normal', 'ofte'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { fra: 'Fra', sjaeldent: 'Sjældent', normal: 'Normal', ofte: 'Ofte' };
export const GAME_CHANCE: Record<Level, number> = { fra: 0, sjaeldent: 0.08, normal: 0.14, ofte: 0.25 };
export const IMPOSTER_CHANCE: Record<Level, number> = { fra: 0, sjaeldent: 0.05, normal: 0.08, ofte: 0.15 };
export const DEFAULT_GAME_CHANCE = GAME_CHANCE.normal;
export const DEFAULT_IMPOSTER_CHANCE = IMPOSTER_CHANCE.normal;
/** At least this many normal cards between two auto events. */
export const COOLDOWN = 3;

export type AutoPick = { type: 'imposter' } | { type: 'game'; kind: GameKind } | null;

export function gameChance(s?: AutoSettings): number {
  return s?.autoChance ?? DEFAULT_GAME_CHANCE;
}
export function imposterChance(s?: AutoSettings): number {
  return s?.imposterChance ?? DEFAULT_IMPOSTER_CHANCE;
}
export function enabledGames(s?: AutoSettings): GameKind[] {
  return (s?.autoGames ?? IMPLEMENTED).filter((k) => IMPLEMENTED.includes(k));
}

/** Nearest level for a stored chance. */
export function levelOf(chance: number, table: Record<Level, number>): Level {
  return LEVELS.reduce((best, l) => (Math.abs(table[l] - chance) < Math.abs(table[best] - chance) ? l : best), 'normal' as Level);
}

/**
 * Rolled on every normal card draw. Imposter first (a hit skips the game roll), then a game from the enabled,
 * playable kinds — never the same one twice in a row when there is a choice. Needs ≥ COOLDOWN normal cards since the last auto event.
 */
export function decideAuto(state: GameState, players: Player[] | number, rng: Rng = Math.random): AutoPick {
  const n = typeof players === 'number' ? players : players.length;
  const c = cardCount(state) + 1;
  if (state.lastAutoCard !== undefined && c - state.lastAutoCard <= COOLDOWN) return null;
  const s = state.settings;
  if (n >= 3 && rng() < imposterChance(s)) return { type: 'imposter' };
  if (n >= 2 && rng() < gameChance(s)) {
    let ok = enabledGames(s).filter((k) => n >= minPlayers(k));
    if (ok.length > 1 && state.lastAutoGame) ok = ok.filter((k) => k !== state.lastAutoGame);
    if (ok.length) return { type: 'game', kind: ok[Math.floor(rng() * ok.length)] };
  }
  return null;
}
