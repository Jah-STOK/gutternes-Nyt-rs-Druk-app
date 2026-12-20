import { describe, expect, it } from 'vitest';
import { BUNDER_CHANCE, canBunder, drinkLevel, rollSpillerSips, scaleSips, scaleText, sips, sipsLabel } from './sips';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('scaleSips', () => {
  it('hygge halves rounding up, min 1', () => {
    expect([1, 2, 3, 4, 5, 9, 10].map((n) => scaleSips(n, 'hygge'))).toEqual([1, 1, 2, 2, 3, 5, 5]);
  });
  it('normal is identity, capped at 10', () => {
    expect(scaleSips(3, 'normal')).toBe(3);
    expect(scaleSips(14, 'normal')).toBe(10);
  });
  it('doed doubles, capped at 10', () => {
    expect([1, 2, 3, 5, 6, 10].map((n) => scaleSips(n, 'doed'))).toEqual([2, 4, 6, 10, 10, 10]);
  });
});

describe('labels', () => {
  it('10 is BUNDER', () => {
    expect(sipsLabel(10)).toBe('BUNDER (10 tår)');
    expect(sipsLabel(1)).toBe('1 tår');
    expect(sips(5, 'doed')).toBe('BUNDER (10 tår)');
    expect(sips(2, 'doed')).toBe('4 tår');
  });
  it('scaleText rewrites every "N tår"', () => {
    expect(scaleText('Drik 3 tår og giv 2 tår', 'doed')).toBe('Drik 6 tår og giv 4 tår');
    expect(scaleText('Drik 3 tår', 'hygge')).toBe('Drik 2 tår');
    expect(scaleText('Drik 3 tår', 'normal')).toBe('Drik 3 tår');
    expect(scaleText('Drik 5 tår', 'doed')).toBe('Drik BUNDER (10 tår)');
    expect(scaleText('Ingen tal her – tår', 'doed')).toBe('Ingen tal her – tår');
  });
  it('drinkLevel defaults to normal', () => {
    expect(drinkLevel(undefined)).toBe('normal');
    expect(drinkLevel({ level: 'doed' })).toBe('doed');
    expect(drinkLevel({ level: 'bogus' as never })).toBe('normal');
  });
});

describe('rollSpillerSips', () => {
  const dist = (level: 'hygge' | 'normal' | 'doed') => {
    const rng = mulberry32(7);
    const n = 20000;
    const c = new Array(11).fill(0);
    for (let i = 0; i < n; i++) c[rollSpillerSips(level, rng)]++;
    return c.map((x) => x / n);
  };
  it('normal: bunder ~5%, mostly 1–5', () => {
    const d = dist('normal');
    expect(d[10]).toBeGreaterThan(0.03);
    expect(d[10]).toBeLessThan(0.07);
    expect(d.slice(1, 6).reduce((a, b) => a + b, 0)).toBeGreaterThan(0.7);
    expect(d.slice(6, 10).reduce((a, b) => a + b, 0)).toBeGreaterThan(0.1);
    expect(d[0]).toBe(0);
  });
  it('doed: bunder ~12%', () => {
    const d = dist('doed');
    expect(d[10]).toBeGreaterThan(0.1);
    expect(d[10]).toBeLessThan(0.14);
  });
  it('hygge: never a bunder, never more than 5', () => {
    const d = dist('hygge');
    expect(d[10]).toBe(0);
    expect(d.slice(6).every((x) => x === 0)).toBe(true);
    expect(BUNDER_CHANCE.hygge).toBe(0);
  });
});

describe('canBunder', () => {
  it('needs 10 cards since the last bunder', () => {
    expect(canBunder(undefined, 'a', 5)).toBe(true);
    expect(canBunder({ a: 5 }, 'a', 14)).toBe(false);
    expect(canBunder({ a: 5 }, 'a', 15)).toBe(true);
    expect(canBunder({ a: 5 }, 'b', 6)).toBe(true);
  });
});
