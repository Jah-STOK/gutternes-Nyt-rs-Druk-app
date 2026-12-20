import { describe, expect, it } from 'vitest';
import { imposterCount, imposterOutcome, roleFor, shouldAutoImposter, startImposter, topVoted } from './imposter';
import { IMPOSTER_WORDS } from './words';
import { newGame, drawNext } from './logic';
import type { Card, Player } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `S${i + 1}` }));

describe('imposterCount', () => {
  it.each([[0, 0], [2, 0], [3, 1], [6, 1], [7, 2], [11, 2], [12, 3], [15, 3], [16, 4], [20, 4]])('n=%i -> %i', (n, c) => {
    expect(imposterCount(n)).toBe(c);
  });
});

describe('words', () => {
  it('has >=8 categories with >=12 words', () => {
    expect(IMPOSTER_WORDS.length).toBeGreaterThanOrEqual(8);
    for (const c of IMPOSTER_WORDS) expect(c.words.length).toBeGreaterThanOrEqual(12);
  });
});

describe('startImposter', () => {
  const base = newGame([], mulberry32(1));
  it('picks distinct imposters among 20 players', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = startImposter(base, mk(20), mulberry32(seed));
      expect(s.phase).toBe('imposter');
      expect(s.round).toBe(1);
      expect(s.current).toBeUndefined();
      expect(s.result).toBeUndefined();
      const r = s.imposter!;
      expect(r.revealed).toBe(false);
      expect(r.imposterIds).toHaveLength(4);
      expect(new Set(r.imposterIds).size).toBe(4);
      for (const id of r.imposterIds) expect(mk(20).map((p) => p.id)).toContain(id);
      const cat = IMPOSTER_WORDS.find((c) => c.category === r.category)!;
      expect(cat.words).toContain(r.word);
    }
  });
  it('uses 1 imposter for 3 players and throws below 3', () => {
    expect(startImposter(base, mk(3), mulberry32(2)).imposter!.imposterIds).toHaveLength(1);
    expect(() => startImposter(base, mk(2))).toThrow('Imposter kræver mindst 3 spillere');
  });
  it('does not mutate input', () => {
    const before = JSON.stringify(base);
    startImposter(base, mk(5), mulberry32(3));
    expect(JSON.stringify(base)).toBe(before);
  });
  it('drawNext clears imposter', () => {
    const cards: Card[] = [{ id: 'a', type: 'mest', text: 'x' }];
    const s = startImposter(newGame(cards, mulberry32(1)), mk(4), mulberry32(4));
    expect(drawNext(s, cards, mk(4), mulberry32(5)).imposter).toBeUndefined();
  });
});

describe('roleFor', () => {
  const round = { category: 'Dyr', word: 'Elefant', imposterIds: ['p1'], revealed: false };
  it('gives word to crew', () => {
    expect(roleFor(round, 'p2')).toEqual({ isImposter: false, text: 'Elefant' });
  });
  it('gives category to imposter', () => {
    expect(roleFor(round, 'p1')).toEqual({ isImposter: true, text: 'Du er imposter! Kategori: Dyr' });
  });
});

describe('imposterOutcome', () => {
  const round = { category: 'Dyr', word: 'Elefant', imposterIds: ['p1', 'p2'], revealed: true };
  it('imposters drink when all caught', () => {
    expect(imposterOutcome(round, ['p2', 'p1'])).toBe('impostere_drikker');
  });
  it('everyone else drinks otherwise', () => {
    expect(imposterOutcome(round, ['p1', 'p3'])).toBe('alle_andre_drikker');
    expect(imposterOutcome(round, [])).toBe('alle_andre_drikker');
  });
});

describe('topVoted', () => {
  it('returns top n, ties by first seen', () => {
    const v = ['b', 'a', 'a', 'c', 'b', 'd'].map((target_id) => ({ target_id }));
    expect(topVoted(v, 2)).toEqual(['b', 'a']);
    expect(topVoted(v, 1)).toEqual(['b']);
    expect(topVoted(v, 10)).toEqual(['b', 'a', 'c', 'd']);
    expect(topVoted([], 2)).toEqual([]);
  });
});

describe('shouldAutoImposter', () => {
  it('every 10th round with >=3 players', () => {
    expect(shouldAutoImposter(0, 5)).toBe(false);
    expect(shouldAutoImposter(10, 5)).toBe(true);
    expect(shouldAutoImposter(20, 3)).toBe(true);
    expect(shouldAutoImposter(10, 2)).toBe(false);
    expect(shouldAutoImposter(9, 5)).toBe(false);
  });
});
