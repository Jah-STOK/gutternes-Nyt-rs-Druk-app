import { describe, expect, it } from 'vitest';
import { STATEMENTS } from './drikhvisContent';
import { ROUND_SIZE, STEP_MS, advanceDrikhvis, dueIn, elapsedOf, initDrikhvis, pauseDrikhvis, resumeDrikhvis, statementOf } from './drikhvis';
import { gameBlockReason, startGame } from './framework';
import type { DrikhvisRound } from './types';
import type { GameState, Player } from '../types';

const players: Player[] = ['a', 'b'].map((id) => ({ id, name: id }));
const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

describe('content', () => {
  it('has ~80 unique statements, all "Drik hvis du …"', () => {
    expect(STATEMENTS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(STATEMENTS).size).toBe(STATEMENTS.length);
    for (const s of STATEMENTS) {
      expect(s.startsWith('Drik hvis du ')).toBe(true);
      expect(s.length).toBeLessThan(90);
    }
  });
  it('avoids off-limits topics', () => {
    const banned = /sex|seksuel|nøgen|alkohol|fuld|stoffer|hash|selvmord|spiseforstyr|bil(en)? (med|efter)|slå|vold|race|religion|bøsse|homo|trans\b|handicap|muslim|jøde|kristen/i;
    for (const s of STATEMENTS) expect(s, s).not.toMatch(banned);
  });
});

describe('initDrikhvis', () => {
  it('draws ROUND_SIZE distinct statements and extends the used list', () => {
    const { game, used } = initDrikhvis([], seeded(1), 1000);
    expect(game.ids).toHaveLength(ROUND_SIZE);
    expect(new Set(game.ids).size).toBe(ROUND_SIZE);
    expect(game.ids.every((i) => i >= 0 && i < STATEMENTS.length)).toBe(true);
    expect(used.sort()).toEqual([...game.ids].sort());
    expect(game).toMatchObject({ kind: 'drikhvis', stage: 'play', idx: 0, startedAt: 1000 });
  });
  it('does not repeat statements across rounds until the pool runs dry', () => {
    let used: number[] = [];
    const seen = new Set<number>();
    for (let r = 0; r < Math.floor(STATEMENTS.length / ROUND_SIZE); r++) {
      const out = initDrikhvis(used, seeded(r + 7), 0);
      for (const i of out.game.ids) { expect(seen.has(i)).toBe(false); seen.add(i); }
      used = out.used;
    }
  });
  it('resets the used list when fewer than ROUND_SIZE remain', () => {
    const used = Array.from({ length: STATEMENTS.length - 3 }, (_, i) => i);
    const out = initDrikhvis(used, seeded(3), 0);
    expect(out.game.ids).toHaveLength(ROUND_SIZE);
    expect(out.used).toHaveLength(ROUND_SIZE);
  });
  it('statementOf maps idx to text', () => {
    const { game } = initDrikhvis([], seeded(2), 0);
    expect(statementOf(game)).toBe(STATEMENTS[game.ids[0]]);
  });
});

const g = (over: Partial<DrikhvisRound> = {}): DrikhvisRound => ({
  kind: 'drikhvis', stage: 'play', ids: [1, 2, 3], idx: 0, startedAt: 1000, ...over });

describe('advance / pause', () => {
  it('advance moves to the next statement and restarts the timer', () => {
    expect(advanceDrikhvis(g(), 7000)).toEqual(g({ idx: 1, startedAt: 7000 }));
  });
  it('advancing past the last statement ends the round', () => {
    expect(advanceDrikhvis(g({ idx: 2 }), 9000).stage).toBe('done');
  });
  it('advance on a done round is a no-op', () => {
    const d = g({ stage: 'done', idx: 2 });
    expect(advanceDrikhvis(d, 9000)).toBe(d);
  });
  it('advance while paused un-pauses', () => {
    const r = advanceDrikhvis(g({ paused: true, elapsedMs: 2000 }), 9000);
    expect(r.paused).toBeFalsy();
    expect(r.elapsedMs).toBeUndefined();
    expect(r.startedAt).toBe(9000);
  });
  it('pause freezes elapsed; resume shifts startedAt', () => {
    const p = pauseDrikhvis(g(), 3500);
    expect(p).toMatchObject({ paused: true, elapsedMs: 2500 });
    expect(dueIn(p, 99999)).toBe(Infinity);
    const r = resumeDrikhvis(p, 10000);
    expect(r.paused).toBeFalsy();
    expect(r.startedAt).toBe(10000 - 2500);
    expect(dueIn(r, 10000)).toBe(STEP_MS - 2500);
  });
  it('elapsedOf is clamped and dueIn never negative', () => {
    expect(elapsedOf(g(), 99999)).toBe(STEP_MS);
    expect(elapsedOf(g(), 500)).toBe(0);
    expect(dueIn(g(), 99999)).toBe(0);
  });
  it('no timer when done', () => {
    expect(dueIn(g({ stage: 'done' }), 2000)).toBe(Infinity);
  });
});

describe('startGame drikhvis', () => {
  const base: GameState = { phase: 'card', round: 3, deck: [], used: [], rules: [] };
  it('starts a round and records used statements in state', () => {
    const s = startGame(base, 'drikhvis', players, seeded(5), 4242);
    expect(s.phase).toBe('game');
    expect(s.game?.kind).toBe('drikhvis');
    if (s.game?.kind !== 'drikhvis') throw new Error();
    expect(s.game.startedAt).toBe(4242);
    expect(s.drikhvisUsed).toEqual(expect.arrayContaining(s.game.ids));
    const s2 = startGame(s, 'drikhvis', players, seeded(6), 5000);
    if (s2.game?.kind !== 'drikhvis') throw new Error();
    for (const i of s2.game.ids) expect(s.game.ids).not.toContain(i);
  });
  it('needs 2 players', () => {
    expect(gameBlockReason('drikhvis', 1)).not.toBeNull();
    expect(gameBlockReason('drikhvis', 2)).toBeNull();
  });
});
