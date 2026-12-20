import { describe, expect, it } from 'vitest';
import { encodeSplit, parseSplit, randomSplit, rollGivSips, splitList, validSplit } from './giv';
import type { Player } from './types';

const players: Player[] = ['a1234567-x', 'b1234567-x', 'c1234567-x', 'd1234567-x'].map((id) => ({ id, name: id[0].toUpperCase() }));
const ids = players.map((p) => p.id);
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('validSplit', () => {
  it('accepts a split that assigns exactly N to other players', () => {
    expect(validSplit({ 'b1234567-x': 2, 'c1234567-x': 1 }, 'a1234567-x', ids, 3)).toBe(true);
  });
  it('rejects wrong totals, self, unknown players and non-positive/fractional amounts', () => {
    const v = (s: Record<string, number>, total = 3) => validSplit(s, 'a1234567-x', ids, total);
    expect(v({ 'b1234567-x': 2 })).toBe(false);
    expect(v({ 'b1234567-x': 4 })).toBe(false);
    expect(v({ 'a1234567-x': 3 })).toBe(false);
    expect(v({ 'zzz': 3 })).toBe(false);
    expect(v({ 'b1234567-x': 3, 'c1234567-x': 0 })).toBe(true); // zero entries are just ignored
    expect(v({ 'b1234567-x': 3.5, 'c1234567-x': -0.5 })).toBe(false);
    expect(v({ 'b1234567-x': 5, 'c1234567-x': -2 })).toBe(false);
    expect(v({})).toBe(false);
    expect(v({ 'b1234567-x': 3 })).toBe(true);
  });
});

describe('encode / parse (short ids, ≤200 chars)', () => {
  it('round-trips', () => {
    const split = { 'b1234567-x': 2, 'd1234567-x': 1 };
    const v = encodeSplit(split);
    expect(v.length).toBeLessThanOrEqual(200);
    expect(parseSplit(v, players, 'a1234567-x', 3)).toEqual(split);
  });
  it('stays short with 20 players and N=10', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, name: `P${i}` }));
    const split: Record<string, number> = {};
    many.slice(1, 11).forEach((p) => { split[p.id] = 1; });
    expect(encodeSplit(split).length).toBeLessThanOrEqual(200);
    expect(parseSplit(encodeSplit(split), many, many[0].id, 10)).toEqual(split);
  });
  it('rejects garbage, wrong sums and the giver themself', () => {
    expect(parseSplit('nonsens', players, 'a1234567-x', 3)).toBeNull();
    expect(parseSplit('b1234567:1', players, 'a1234567-x', 3)).toBeNull();
    expect(parseSplit('a1234567:3', players, 'a1234567-x', 3)).toBeNull();
    expect(parseSplit('b1234567:x', players, 'a1234567-x', 3)).toBeNull();
    expect(parseSplit('', players, 'a1234567-x', 3)).toBeNull();
  });
});

describe('randomSplit', () => {
  it('always totals N, never gives to the giver, only to the listed players', () => {
    for (let n = 2; n <= 10; n++) {
      for (let seed = 0; seed < 20; seed++) {
        let a = seed + 1;
        const rng = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
        const s = randomSplit(['b', 'c', 'd'], n, rng);
        expect(Object.values(s).reduce((x, y) => x + y, 0)).toBe(n);
        expect(Object.keys(s).every((k) => ['b', 'c', 'd'].includes(k))).toBe(true);
      }
    }
  });
  it('is deterministic for a given rng and handles a single receiver', () => {
    expect(randomSplit(['b'], 4, seq(0.5))).toEqual({ b: 4 });
    expect(randomSplit(['b', 'c'], 2, seq(0, 0.99))).toEqual({ b: 1, c: 1 });
  });
  it('gives nothing when there is nobody to give to', () => {
    expect(randomSplit([], 3, Math.random)).toEqual({});
  });
});

describe('rollGivSips', () => {
  it('2–6 on normal, scaled by level, never above 10', () => {
    for (let i = 0; i <= 10; i++) {
      const r = i / 10.01;
      const n = rollGivSips('normal', () => r);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(6);
      expect(rollGivSips('doed', () => r)).toBe(Math.min(10, n * 2));
      expect(rollGivSips('hygge', () => r)).toBe(Math.ceil(n / 2));
    }
  });
});

describe('splitList', () => {
  it('names in descending order with "tår" (and "tår" also for 1)', () => {
    expect(splitList({ b: 1, c: 2 }, [{ id: 'b', name: 'Mikkel' }, { id: 'c', name: 'Søren' }])).toEqual([
      { id: 'c', name: 'Søren', sips: 2 }, { id: 'b', name: 'Mikkel', sips: 1 },
    ]);
  });
});
