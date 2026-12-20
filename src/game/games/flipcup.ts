import type { Player } from '../types';
import type { FlipcupRound } from './types';

type Rng = () => number;
interface Ans { player_id: string; round: number; value: string }
export type Team = 'A' | 'B';

export const TEAM_NAME: Record<Team, string> = { A: 'Hold Kransekage', B: 'Hold Raket' };

/** Sweet spot on the 0..1 power gauge. */
export interface Zone { centre: number; width: number }
export const ZONE_WIDTH = 0.18;

export function slotKey(team: Team, i: number): number {
  return team === 'A' ? i : 1000 + i;
}

/** Shuffle, split ⌈n/2⌉ / ⌊n/2⌋. Odd: the smaller team's first player flips twice (appended again) so both need equal landings. */
export function makeTeams(players: Player[], rng: Rng = Math.random): { teamA: string[]; teamB: string[] } {
  const ids = players.map((p) => p.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const half = Math.ceil(ids.length / 2);
  // Which team is the bigger one is random too, so the same side isn't always the one with a double flipper.
  const bigFirst = rng() < 0.5;
  const big = ids.slice(0, half);
  const small = ids.slice(half);
  if (big.length > small.length && small.length > 0) small.push(small[0]);
  return bigFirst ? { teamA: big, teamB: small } : { teamA: small, teamB: big };
}

export function initFlipcup(players: Player[], rng: Rng = Math.random, round = 1): FlipcupRound {
  return { kind: 'flipcup', stage: 'play', ...makeTeams(players, rng), skipped: [], round };
}

/** Host "Omkamp": new random teams, new round number so old landings don't count. */
export function rematchFlipcup(players: Player[], rng: Rng, round: number): FlipcupRound {
  return initFlipcup(players, rng, round);
}

/** Landings recorded by `playerId` this round (their answer value). */
export function landedCount(answers: Ans[], playerId: string, round: number): number {
  const a = answers.find((x) => x.player_id === playerId && x.round === round);
  const n = a ? Number(a.value) : 0;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function order(g: FlipcupRound, team: Team): string[] {
  return team === 'A' ? g.teamA : g.teamB;
}

function slotDone(g: FlipcupRound, team: Team, i: number, answers: Ans[]): boolean {
  if (g.skipped.includes(slotKey(team, i))) return true;
  const o = order(g, team);
  const p = o[i];
  // Landings needed = this player's not-skipped slots up to and including this one
  // (a skipped earlier slot of a double flipper must not demand an extra landing later).
  let need = 0;
  for (let k = 0; k <= i; k++) if (o[k] === p && !g.skipped.includes(slotKey(team, k))) need++;
  return landedCount(answers, p, g.round) >= need;
}

/** Number of leading slots that are satisfied. */
export function teamProgress(g: FlipcupRound, team: Team, answers: Ans[]): number {
  const o = order(g, team);
  let n = 0;
  while (n < o.length && slotDone(g, team, n, answers)) n++;
  return n;
}

/** Index of the team's active slot, or -1 when the team is finished. */
export function activeSlot(g: FlipcupRound, team: Team, answers: Ans[]): number {
  const n = teamProgress(g, team, answers);
  return n >= order(g, team).length ? -1 : n;
}

/** First finished team wins. If both show finished in the same snapshot A wins (deterministic; practically impossible). */
export function winnerOf(g: FlipcupRound, answers: Ans[]): Team | null {
  if (activeSlot(g, 'A', answers) === -1) return 'A';
  if (activeSlot(g, 'B', answers) === -1) return 'B';
  return null;
}

/** Host "Spring over": skip the team's active slot (player left / phone died). */
export function skipActive(g: FlipcupRound, team: Team, answers: Ans[]): FlipcupRound {
  const i = activeSlot(g, team, answers);
  if (i === -1) throw new Error('Holdet er færdigt');
  return { ...g, skipped: [...g.skipped, slotKey(team, i)] };
}

export function finishFlipcup(g: FlipcupRound, winner: Team): FlipcupRound {
  return { ...g, stage: 'done', winner };
}

export function loserOf(winner: Team): Team {
  return winner === 'A' ? 'B' : 'A';
}

/** Random sweet-spot centre in 0.35+w/2 … 0.85-w/2 so the whole zone stays within 0.35–0.85. */
export function randomZone(rng: Rng = Math.random): Zone {
  const lo = 0.35 + ZONE_WIDTH / 2;
  const hi = 0.85 - ZONE_WIDTH / 2;
  return { centre: lo + rng() * (hi - lo), width: ZONE_WIDTH };
}

export function judge(power: number, zone: Zone): 'land' | 'hard' | 'soft' {
  if (Math.abs(power - zone.centre) <= zone.width / 2) return 'land';
  return power > zone.centre ? 'hard' : 'soft';
}

/** Upward flick speed (px/ms) → 0..1 power. */
export const VMAX = 2.2;
export function powerFromVelocity(v: number): number {
  return Math.max(0, Math.min(1, v / VMAX));
}

/** Pendulum 0→1→0 over `period` ms. */
export function pendulum(elapsedMs: number, period = 1200): number {
  const t = (elapsedMs % period) / period;
  return t < 0.5 ? t * 2 : (1 - t) * 2;
}
