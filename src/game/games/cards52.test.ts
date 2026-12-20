import { describe, expect, it } from 'vitest';
import { isRed, newDeck, rankOf, rankValue, suitOf } from './cards52';

describe('cards52', () => {
  it('newDeck has 52 unique cards', () => {
    const d = newDeck();
    expect(d).toHaveLength(52);
    expect(new Set(d).size).toBe(52);
    expect(d.every((c) => /^[SHDC](A|[2-9]|10|J|Q|K)$/.test(c))).toBe(true);
  });
  it('newDeck is shuffled by rng', () => {
    expect(newDeck(() => 0)).not.toEqual(newDeck(() => 0.99));
  });
  it('parses suit, rank and value (ace high)', () => {
    expect(suitOf('H10')).toBe('H');
    expect(rankOf('H10')).toBe('10');
    expect(rankValue('SA')).toBe(14);
    expect(rankValue('DK')).toBe(13);
    expect(rankValue('C7')).toBe(7);
    expect(rankValue('H10')).toBe(10);
    expect(rankValue('DJ')).toBe(11);
  });
  it('red for H/D, black for S/C', () => {
    expect(isRed('H3')).toBe(true);
    expect(isRed('DA')).toBe(true);
    expect(isRed('S3')).toBe(false);
    expect(isRed('CK')).toBe(false);
  });
});
