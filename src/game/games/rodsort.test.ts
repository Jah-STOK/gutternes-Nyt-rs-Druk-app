import { describe, expect, it } from 'vitest';
import type { Player } from '../types';
import { continueRodSort, guessCorrect, hasNextRodSort, initRodSort, nextRodSort, resolveRodSort } from './rodsort';
import type { RodSortRound } from './types';

const players: Player[] = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
const round = (deck: string[], over: Partial<RodSortRound> = {}): RodSortRound =>
  ({ kind: 'rodsort', playerId: 'a', deck, stage: 'farve', ...over });

describe('rodsort', () => {
  it('init picks a player, full deck, farve', () => {
    const r = initRodSort(players, () => 0.5);
    expect(r.stage).toBe('farve');
    expect(r.deck).toHaveLength(52);
    expect(players.map((p) => p.id)).toContain(r.playerId);
  });
  it('colour: H/D red, S/C black', () => {
    expect(guessCorrect('rod', 'H5')).toBe(true);
    expect(guessCorrect('rod', 'D9')).toBe(true);
    expect(guessCorrect('rod', 'S5')).toBe(false);
    expect(guessCorrect('sort', 'S5')).toBe(true);
    expect(guessCorrect('sort', 'C2')).toBe(true);
    expect(guessCorrect('sort', 'H2')).toBe(false);
  });
  it('higher/lower with ace high, tie wrong', () => {
    expect(guessCorrect('hoj', 'SA', 'HK')).toBe(true);
    expect(guessCorrect('lav', 'SA', 'HK')).toBe(false);
    expect(guessCorrect('lav', 'S2', 'HA')).toBe(true);
    expect(guessCorrect('hoj', 'S7', 'H7')).toBe(false);
    expect(guessCorrect('lav', 'S7', 'H7')).toBe(false);
  });
  it('farve resolve: draws, moves to hojlav with prev = current', () => {
    const r = resolveRodSort(round(['H5', 'S2']), 'rod');
    expect(r.current).toBe('H5');
    expect(r.prev).toBe('H5');
    expect(r.stage).toBe('hojlav');
    expect(r.correct).toBe(true);
    expect(r.guess).toBe('rod');
    expect(r.deck).toEqual(['S2']);
    expect(resolveRodSort(round(['H5']), 'sort').correct).toBe(false);
  });
  it('hojlav resolve compares with prev and keeps it', () => {
    const r = resolveRodSort(round(['S9'], { stage: 'hojlav', prev: 'H5' }), 'hoj');
    expect(r.correct).toBe(true);
    expect(r.prev).toBe('H5');
    expect(r.current).toBe('S9');
    expect(resolveRodSort(round(['S5'], { stage: 'hojlav', prev: 'H5' }), 'hoj').correct).toBe(false);
  });
  it('continue makes the revealed card the one to beat', () => {
    const r = continueRodSort(resolveRodSort(round(['S9', 'C3'], { stage: 'hojlav', prev: 'H5' }), 'hoj'));
    expect(r.prev).toBe('S9');
    expect(r.current).toBeUndefined();
    expect(r.guess).toBeUndefined();
    expect(r.stage).toBe('hojlav');
  });
  it('spring over picks different player', () => {
    for (let i = 0; i < 20; i++) {
      const n = nextRodSort(round(['H2', 'H3', 'H4', 'H5'], { playerId: 'b' }), players, () => i / 20)!;
      expect(n.playerId).not.toBe('b');
      expect(n.stage).toBe('farve');
      expect(n.current).toBeUndefined();
    }
  });
  it('everybody gets exactly one turn, then nobody is left', () => {
    for (let i = 0; i < 20; i++) {
      const rng = () => ((i * 7) % 20) / 20;
      let r: RodSortRound | null = initRodSort(players, rng);
      const seen: string[] = [];
      while (r) {
        seen.push(r.playerId);
        expect(hasNextRodSort(r, players)).toBe(seen.length < players.length);
        r = nextRodSort(continueRodSort(resolveRodSort(r, 'rod')), players, rng);
      }
      expect([...seen].sort()).toEqual(['a', 'b', 'c']);
    }
  });
  it('a player who joins late still gets a turn, one who left is not waited for', () => {
    const last = round([], { playerId: 'c', played: ['a', 'b'] });
    expect(nextRodSort(last, players)).toBeNull();
    expect(nextRodSort(last, [...players, { id: 'd', name: 'd' }])?.playerId).toBe('d');
    expect(nextRodSort(round([], { playerId: 'a', played: ['b'] }), players.slice(0, 2))).toBeNull();
  });
  it('empty deck reshuffles', () => {
    expect(resolveRodSort(round([]), 'rod').current).toBeDefined();
  });
});
