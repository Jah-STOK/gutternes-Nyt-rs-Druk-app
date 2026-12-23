import type { Player } from '../types';
import type { ForsaetRound } from './types';

type Rng = () => number;
interface Ans { player_id: string; round: number; value: string }
interface Vote { voter_id: string; target_id: string }

export const MAX_FORSAET = 12;
export const MIN_WRITERS = 3;
export const MAX_LEN = 120;

export function initForsaet(): ForsaetRound {
  return { kind: 'forsaet', stage: 'skriv', order: [], index: 0 };
}

/** Trimmed, capped text, or '' if empty. */
export function cleanForsaet(text: string): string {
  return text.trim().slice(0, MAX_LEN);
}

/** “text” with one pair of marks: marks the player typed around it all are dropped, pairs inside become ‘single’. */
export function quoteForsaet(text: string): string {
  const whole = text.match(/^["“”„»«]([^"“”„»«]*)["“”„»«]$/);
  return `“${whole ? whole[1].trim() : text.replace(/["“”„»«]([^"“”„»«]*)["“”„»«]/g, '‘$1’')}”`;
}

/** Players still in the room with a non-empty answer for `round`. Late joiners count. */
export function forsaetWriters(answers: Ans[], round: number, players: Player[]): string[] {
  const ids = new Set(players.map((p) => p.id));
  return answers
    .filter((a) => a.round === round && ids.has(a.player_id) && cleanForsaet(a.value) !== '')
    .map((a) => a.player_id);
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Host taps "Gæt": needs ≥3 writers; shuffles and keeps at most 12 so writeRound stays in the answers window. */
export function startGaet(g: ForsaetRound, writeRound: number, writers: string[], rng: Rng = Math.random): ForsaetRound {
  if (writers.length < MIN_WRITERS) throw new Error('Mindst 3 skal have skrevet et forsæt');
  return { ...g, stage: 'gaet', order: shuffle(writers, rng).slice(0, MAX_FORSAET), index: 0, writeRound };
}

/**
 * Votes → drinks. authorDrinks = number of right guessers (the author drinks one per).
 * If nobody guessed right, wrongIds are the (wrong) guessers who drink; otherwise empty.
 */
export function forsaetOutcome(authorId: string, votes: Vote[]): { authorDrinks: number; wrongIds: string[] } {
  const right = votes.filter((v) => v.target_id === authorId).length;
  if (right > 0) return { authorDrinks: right, wrongIds: [] };
  return { authorDrinks: 0, wrongIds: votes.map((v) => v.voter_id) };
}
