import type { DrikhvisRound } from './types';
import { STATEMENTS } from './drikhvisContent';

type Rng = () => number;

export const ROUND_SIZE = 10;
/** How long each statement stays up before the host's phone moves on. */
export const STEP_MS = 6000;

/** Draws ROUND_SIZE statements not in `used` (the whole pool again if fewer remain). Returns the round and the new used list. */
export function initDrikhvis(used: number[], rng: Rng = Math.random, now: number = Date.now()): { game: DrikhvisRound; used: number[] } {
  let seen = new Set(used.filter((i) => i >= 0 && i < STATEMENTS.length));
  let pool = STATEMENTS.map((_, i) => i).filter((i) => !seen.has(i));
  if (pool.length < ROUND_SIZE) {
    seen = new Set();
    pool = STATEMENTS.map((_, i) => i);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const ids = pool.slice(0, ROUND_SIZE);
  return {
    game: { kind: 'drikhvis', stage: 'play', ids, idx: 0, startedAt: now },
    used: [...seen, ...ids],
  };
}

export function statementOf(g: DrikhvisRound): string {
  return STATEMENTS[g.ids[g.idx]] ?? '';
}

/** The part after "Drik hvis " – the UI shows "DRIK HVIS…" as the label. */
export function statementBody(text: string): string {
  return text.replace(/^Drik hvis\s+/i, '');
}

/** Time the current statement has been up (frozen while paused), 0..STEP_MS. */
export function elapsedOf(g: DrikhvisRound, now: number): number {
  const e = g.paused ? (g.elapsedMs ?? 0) : now - g.startedAt;
  return Math.max(0, Math.min(STEP_MS, e));
}

/** ms until the host should advance; Infinity when paused or finished. */
export function dueIn(g: DrikhvisRound, now: number): number {
  if (g.stage !== 'play' || g.paused) return Infinity;
  return Math.max(0, STEP_MS - elapsedOf(g, now));
}

/** Next statement (also un-pauses), or the end screen after the last one. */
export function advanceDrikhvis(g: DrikhvisRound, now: number): DrikhvisRound {
  if (g.stage === 'done') return g;
  const { paused: _p, elapsedMs: _e, ...rest } = g;
  if (g.idx + 1 >= g.ids.length) return { ...rest, stage: 'done' };
  return { ...rest, idx: g.idx + 1, startedAt: now };
}

export function pauseDrikhvis(g: DrikhvisRound, now: number): DrikhvisRound {
  if (g.stage !== 'play' || g.paused) return g;
  return { ...g, paused: true, elapsedMs: elapsedOf(g, now) };
}

export function resumeDrikhvis(g: DrikhvisRound, now: number): DrikhvisRound {
  if (!g.paused) return g;
  const { paused: _p, elapsedMs, ...rest } = g;
  return { ...rest, startedAt: now - (elapsedMs ?? 0) };
}
