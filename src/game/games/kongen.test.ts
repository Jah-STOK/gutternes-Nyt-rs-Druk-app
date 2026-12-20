import { describe, expect, it } from 'vitest';
import { GROUPS, drawKongen, initKongen, kongenDone, ruleFor } from './kongen';
import type { KongenRound } from './types';

const round = (deck: string[], kings = 0): KongenRound => ({ kind: 'kongen', deck, drawn: [], kings });

describe('kongen', () => {
  it('init has a full 52 deck, nothing drawn', () => {
    const r = initKongen();
    expect(r.deck).toHaveLength(52);
    expect(new Set(r.deck).size).toBe(52);
    expect(r.drawn).toEqual([]);
    expect(r.kings).toBe(0);
  });
  it('draw pops the next card', () => {
    const r = drawKongen(round(['H3', 'S9']));
    expect(r.current).toBe('H3');
    expect(r.deck).toEqual(['S9']);
    expect(r.drawn).toEqual(['H3']);
  });
  it('fourth king detected', () => {
    let r = round(['SK', 'HK', 'DK', 'CK', 'H2']);
    for (let i = 0; i < 3; i++) r = drawKongen(r);
    expect(r.kings).toBe(3);
    expect(kongenDone(r)).toBe(false);
    r = drawKongen(r);
    expect(r.kings).toBe(4);
    expect(kongenDone(r)).toBe(true);
    expect(ruleFor(r.current!, r.kings).text).toBe('Du drikker 3 tår af kongens bæger! 👑');
  });
  it('extra set on 4 and cleared after', () => {
    let r = drawKongen(round(['H4', 'S9']), () => 0);
    expect(r.extra).toBe(GROUPS[0]);
    r = drawKongen(r);
    expect(r.extra).toBeUndefined();
  });
  it('has at least 8 groups', () => expect(GROUPS.length).toBeGreaterThanOrEqual(8));
  it('ruleFor HA is vandfald, others have rules', () => {
    expect(ruleFor('HA', 0).title).toBe('Vandfald');
    expect(ruleFor('S2', 0).title).toBe('Du');
    expect(ruleFor('SK', 1).title).toBe('Kongens bæger');
    for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) {
      expect(ruleFor('H' + r, 0).text.length).toBeGreaterThan(3);
    }
  });
  it('draw on empty deck is a no-op and done', () => {
    const r = round([]);
    expect(drawKongen(r)).toBe(r);
    expect(kongenDone(r)).toBe(true);
  });
});
