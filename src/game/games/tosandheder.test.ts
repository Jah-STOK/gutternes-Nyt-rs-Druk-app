import { describe, expect, it } from 'vitest';
import { hasNextTeller, initTosandheder, isStatement, nextTeller, revealTosandheder, tosandhederOutcome } from './tosandheder';
import { minPlayers, gameBlockReason, gameLabel, startGame, randomKind } from './framework';
import type { GameState, Player } from '../types';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const ids = players.map((p) => p.id);
const ans = (player_id: string, round: number, value: string) => ({ player_id, round, value });

describe('initTosandheder', () => {
  it('shuffles all players, starts in tell with the given round', () => {
    const g = initTosandheder(players, () => 0.3, 7);
    expect([...g.order].sort()).toEqual(ids);
    expect(g).toMatchObject({ kind: 'tosandheder', idx: 0, stage: 'tell', rounds: [7] });
    expect(g.lie).toBeUndefined();
  });
  it('validates statements', () => {
    expect(['1', '2', '3'].every(isStatement)).toBe(true);
    expect(isStatement('0')).toBe(false);
    expect(isStatement('sandhed')).toBe(false);
  });
});

describe('reveal', () => {
  const g = initTosandheder(players, () => 0, 10);
  const teller = g.order[0];
  const others = ids.filter((i) => i !== teller);
  it('locks lie + guesses of present guessers only', () => {
    const r = revealTosandheder(g, [ans(teller, 10, '2'), ans(others[0], 10, '2'), ans(others[1], 10, '3'), ans(others[2], 9, '2'), ans('zz', 10, '1')], ids);
    expect(r.stage).toBe('reveal');
    expect(r.lie).toBe(2);
    expect(r.guesses).toEqual({ [others[0]]: 2, [others[1]]: 3 });
  });
  it('ignores invalid values and the teller as guesser', () => {
    const r = revealTosandheder(g, [ans(teller, 10, '1'), ans(others[0], 10, '9')], ids);
    expect(r.guesses).toEqual({});
  });
  it('throws when teller has not locked in, or wrong stage, or double reveal', () => {
    expect(() => revealTosandheder(g, [ans(others[0], 10, '1')], ids)).toThrow();
    const r = revealTosandheder(g, [ans(teller, 10, '1')], ids);
    expect(() => revealTosandheder(r, [ans(teller, 10, '1')], ids)).toThrow(/Allerede/);
  });
});

describe('outcome', () => {
  const g0 = initTosandheder(players, () => 0, 10);
  const t = g0.order[0];
  const [x, y, z] = ids.filter((i) => i !== t);
  const mk = (guesses: Record<string, number>) => ({ ...g0, stage: 'reveal' as const, lie: 2, guesses });
  it('splits right / wrong; non-guessers count as wrong', () => {
    const o = tosandhederOutcome(mk({ [x]: 2, [y]: 1 }), ids);
    expect(o).toMatchObject({ tellerId: t, lie: 2, right: [x], wrong: [y, z], nobodyRight: false, allRight: false });
  });
  it('nobody right', () => {
    expect(tosandhederOutcome(mk({ [x]: 1, [y]: 3 }), ids)).toMatchObject({ right: [], nobodyRight: true, allRight: false });
  });
  it('everybody right', () => {
    const o = tosandhederOutcome(mk({ [x]: 2, [y]: 2, [z]: 2 }), ids);
    expect(o).toMatchObject({ wrong: [], allRight: true, nobodyRight: false });
  });
  it('absent players are not counted; throws before reveal', () => {
    expect(tosandhederOutcome(mk({ [x]: 2, [y]: 2, [z]: 2 }), [t, x]).allRight).toBe(true);
    expect(() => tosandhederOutcome(g0, ids)).toThrow();
  });
});

describe('nextTeller', () => {
  it('advances with a new round and goes back to tell', () => {
    const g = { ...initTosandheder(players, () => 0, 10), stage: 'reveal' as const, lie: 1, guesses: {} };
    const n = nextTeller(g, 10, ids);
    expect(n.round).toBe(11);
    expect(n.game).toMatchObject({ idx: 1, stage: 'tell', rounds: [10, 11] });
    expect(n.game.lie).toBeUndefined();
    expect(n.game.guesses).toBeUndefined();
  });
  it('skips absent tellers; throws after the last', () => {
    const g = initTosandheder(players, () => 0, 10);
    const present = ids.filter((i) => i !== g.order[1]);
    expect(nextTeller(g, 10, present).game.idx).toBe(2);
    expect(hasNextTeller({ ...g, idx: 3 }, ids)).toBe(false);
    expect(() => nextTeller({ ...g, idx: 3 }, 10, ids)).toThrow();
  });
});

describe('framework', () => {
  const base = (): GameState => ({ phase: 'card', round: 3, deck: [], used: [], rules: [] });
  it('min 3 players, label, start', () => {
    expect(minPlayers('tosandheder')).toBe(3);
    expect(gameLabel('tosandheder')).toBe('To sandheder og en løgn');
    expect(gameBlockReason('tosandheder', 2)).toMatch(/mindst 3/);
    expect(gameBlockReason('tosandheder', 3)).toBeNull();
    expect(() => startGame(base(), 'tosandheder', players.slice(0, 2))).toThrow(/mindst 3/);
    const s = startGame(base(), 'tosandheder', players);
    if (s.game?.kind !== 'tosandheder') throw new Error();
    expect(s.game.rounds).toEqual([s.round]);
  });
  it('auto pool respects min', () => {
    for (let i = 0; i < 80; i++) expect(randomKind(2)).not.toBe('tosandheder');
  });
});
