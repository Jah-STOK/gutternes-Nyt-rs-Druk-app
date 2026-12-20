import type { Player } from '../types';
import type { TosandhederRound } from './types';

type Rng = () => number;
interface Ans { player_id: string; round: number; value: string }

export interface TosandhederOutcome {
  tellerId: string;
  lie: number;
  right: string[];
  wrong: string[];
  nobodyRight: boolean;
  allRight: boolean;
}

/** Statement numbers are '1'..'3'. */
export function isStatement(v: string): boolean {
  return v === '1' || v === '2' || v === '3';
}

/** Everybody tells once, in random order; the first teller plays in `firstRound`. */
export function initTosandheder(players: Player[], rng: Rng = Math.random, firstRound = 1): TosandhederRound {
  const order = players.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { kind: 'tosandheder', order, idx: 0, stage: 'tell', rounds: [firstRound] };
}

/** Host "Afslør": locks the teller's lie and the guesses present right now. Throws unless the teller has locked in. */
export function revealTosandheder(g: TosandhederRound, answers: Ans[], presentIds: string[]): TosandhederRound {
  if (g.stage === 'reveal') throw new Error('Allerede afsløret');
  const tellerId = g.order[g.idx];
  const round = g.rounds[g.idx];
  const rows = answers.filter((a) => a.round === round && presentIds.includes(a.player_id) && isStatement(a.value));
  const lie = rows.find((a) => a.player_id === tellerId);
  if (!lie) throw new Error('Fortælleren har ikke låst sit svar endnu');
  const guesses: Record<string, number> = {};
  for (const a of rows) if (a.player_id !== tellerId) guesses[a.player_id] = Number(a.value);
  return { ...g, stage: 'reveal', lie: Number(lie.value), guesses };
}

export function tosandhederOutcome(g: TosandhederRound, presentIds: string[]): TosandhederOutcome {
  if (g.stage !== 'reveal' || g.lie === undefined) throw new Error('Ikke afsløret endnu');
  const tellerId = g.order[g.idx];
  const guessers = presentIds.filter((id) => id !== tellerId);
  const right = guessers.filter((id) => g.guesses?.[id] === g.lie);
  const wrong = guessers.filter((id) => g.guesses?.[id] !== g.lie);
  return {
    tellerId,
    lie: g.lie,
    right,
    wrong,
    nobodyRight: guessers.length > 0 && right.length === 0,
    allRight: guessers.length > 0 && wrong.length === 0,
  };
}

function nextIdx(g: TosandhederRound, presentIds: string[]): number {
  for (let i = g.idx + 1; i < g.order.length; i++) if (presentIds.includes(g.order[i])) return i;
  return -1;
}

export function hasNextTeller(g: TosandhederRound, presentIds: string[]): boolean {
  return nextIdx(g, presentIds) !== -1;
}

/** Host "Næste fortæller" / "Spring over": next present teller gets its own round number. */
export function nextTeller(g: TosandhederRound, stateRound: number, presentIds: string[]): { game: TosandhederRound; round: number } {
  const idx = nextIdx(g, presentIds);
  if (idx === -1) throw new Error('Ingen flere fortællere');
  const round = stateRound + 1;
  const rounds = [...g.rounds];
  rounds[idx] = round;
  return { game: { kind: 'tosandheder', order: g.order, idx, stage: 'tell', rounds }, round };
}
