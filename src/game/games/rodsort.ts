import type { Player } from '../types';
import { isRed, newDeck, rankValue } from './cards52';
import type { RodSortRound } from './types';

type Rng = () => number;

export function initRodSort(players: Player[], rng: Rng = Math.random): RodSortRound {
  return { kind: 'rodsort', playerId: players[Math.floor(rng() * players.length)].id, deck: newDeck(rng), stage: 'farve' };
}

/** Players who still haven't had their turn. */
function waitingRodSort(r: RodSortRound, players: Player[]): Player[] {
  return players.filter((p) => p.id !== r.playerId && !r.played?.includes(p.id));
}

export function hasNextRodSort(r: RodSortRound, players: Player[]): boolean {
  return waitingRodSort(r, players).length > 0;
}

export function isGuess(v: string): v is 'rod' | 'sort' | 'hoj' | 'lav' {
  return v === 'rod' || v === 'sort' || v === 'hoj' || v === 'lav';
}

/** Is `guess` right for `card` (compared with `prev` for hoj/lav; tie = wrong)? */
export function guessCorrect(guess: string, card: string, prev?: string): boolean {
  if (guess === 'rod') return isRed(card);
  if (guess === 'sort') return !isRed(card);
  if (!prev) return false;
  const a = rankValue(card);
  const b = rankValue(prev);
  if (guess === 'hoj') return a > b;
  if (guess === 'lav') return a < b;
  return false;
}

/**
 * Draws the next card for the chosen player's guess. After a farve guess the stage moves to hojlav with
 * prev = current. A hojlav guess compares with `prev` and leaves it, so the reveal can show both cards.
 */
export function resolveRodSort(r: RodSortRound, guess: string, rng: Rng = Math.random): RodSortRound {
  const [card, ...rest] = r.deck.length ? r.deck : newDeck(rng);
  const correct = guessCorrect(guess, card, r.stage === 'hojlav' ? r.prev : undefined);
  return {
    ...r,
    deck: rest,
    stage: 'hojlav',
    prev: r.stage === 'farve' ? card : r.prev,
    current: card,
    guess,
    correct,
  };
}

/** Same player keeps going after a right guess: the revealed card becomes the one to beat. */
export function continueRodSort(r: RodSortRound): RodSortRound {
  return { ...r, stage: 'hojlav', prev: r.current, current: undefined, guess: undefined, correct: undefined };
}

/** A random player who hasn't had a turn, stage farve, cards cleared. Null when everybody has had one. */
export function nextRodSort(r: RodSortRound, players: Player[], rng: Rng = Math.random): RodSortRound | null {
  const pool = waitingRodSort(r, players);
  if (!pool.length) return null;
  const n = initRodSort(pool, rng);
  return { ...n, played: [...(r.played ?? []), r.playerId], deck: r.deck.length >= 4 ? r.deck : n.deck };
}
