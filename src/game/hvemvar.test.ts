import { describe, expect, it } from 'vitest';
import { composeHvemvar, displayAnswer, hvemvarOutcome, levenshtein, matchesAnswer, normalizeName, parseHvemvar } from './hvemvar';

const JEPPE = ['Jeppe', 'JD', 'Jungle Dil'];
const JONAS = ['Jonas', 'Jones'];

describe('normalizeName', () => {
  it('lowercases, trims, strips punctuation', () => {
    expect(normalizeName('  J.D. ')).toBe('jd');
    expect(normalizeName('Jungle-Dil!')).toBe('jungledil');
    expect(normalizeName('Jens 2')).toBe('jens');
  });
  it('maps æøå and strips other accents', () => {
    expect(normalizeName('Bæk')).toBe('baek');
    expect(normalizeName('Søren')).toBe('soeren');
    expect(normalizeName('Åge')).toBe('aage');
    expect(normalizeName('José Ñandú')).toBe('josenandu');
    expect(normalizeName('Aage')).toBe(normalizeName('Åge'));
    expect(normalizeName('Soeren')).toBe(normalizeName('Søren'));
  });
});

describe('levenshtein', () => {
  it('counts edits', () => {
    expect(levenshtein('jeppe', 'jepe')).toBe(1);
    expect(levenshtein('abc', 'abc')).toBe(0);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });
});

describe('matchesAnswer', () => {
  it.each(['jeppe', 'Jeppe', 'JEPPE ', 'Jepe', 'Jeppee', 'jeppa', 'JD', 'jd', 'j.d.', 'J D', 'jungle dil', 'Jungle Dil', 'Junglediil', 'jungel dil', 'Jungle-dill'])(
    '%s matches Jeppe/JD/Jungle Dil', (g) => { expect(matchesAnswer(g, JEPPE)).toBe(true); });
  it.each(['', '  ', '...', 'Jonas', 'J', 'jeb', 'Mikkel', 'JDD', 'jungle', 'dil'])(
    '%s does not match Jeppe/JD/Jungle Dil', (g) => { expect(matchesAnswer(g, JEPPE)).toBe(false); });
  it('short answers (<4) need an exact match', () => {
    expect(matchesAnswer('jx', ['JD'])).toBe(false);
    expect(matchesAnswer('kim', ['Kim'])).toBe(true);
    expect(matchesAnswer('kam', ['Kim'])).toBe(false);
  });
  it('4–7 chars allow one typo, 8+ allow two', () => {
    expect(matchesAnswer('jonaz', ['Jonas'])).toBe(true);
    expect(matchesAnswer('jonzz', ['Jonas'])).toBe(false);
    expect(matchesAnswer('christan', ['Christian'])).toBe(true);
    expect(matchesAnswer('crhistian', ['Christian'])).toBe(true);
    expect(matchesAnswer('crhistn', ['Christian'])).toBe(false);
  });
  it('Jonas / Jones both accepted when both listed', () => {
    expect(matchesAnswer('Jonas', JONAS)).toBe(true);
    expect(matchesAnswer('Jones', JONAS)).toBe(true);
    expect(matchesAnswer('jonas boener', JONAS)).toBe(false);
    expect(matchesAnswer('Jens', JONAS)).toBe(false);
  });
  it('æøå consistent on both sides', () => {
    expect(matchesAnswer('Soeren', ['Søren'])).toBe(true);
    expect(matchesAnswer('søren', ['Soeren'])).toBe(true);
    expect(matchesAnswer('Aage', ['Åge'])).toBe(true);
  });
  it('empty accepted list never matches', () => {
    expect(matchesAnswer('x', [])).toBe(false);
    expect(matchesAnswer('abc', ['', '...'])).toBe(false);
  });
});

describe('parse / compose / display', () => {
  it('round-trips', () => {
    const t = composeHvemvar('Hvem bollede på Molly Malones toilet?', 'Jeppe, JD , Jungle Dil');
    expect(t).toBe('Hvem bollede på Molly Malones toilet? || Jeppe | JD | Jungle Dil');
    expect(parseHvemvar(t)).toEqual({ question: 'Hvem bollede på Molly Malones toilet?', answers: JEPPE });
  });
  it('tolerates missing separator and empty parts', () => {
    expect(parseHvemvar('Bare et spørgsmål')).toEqual({ question: 'Bare et spørgsmål', answers: [] });
    expect(parseHvemvar('Q || a | | b |')).toEqual({ question: 'Q', answers: ['a', 'b'] });
    expect(parseHvemvar('Q || a || b')).toEqual({ question: 'Q', answers: ['a', '| b'.slice(2) || 'b'].filter(Boolean) });
  });
  it('displayAnswer', () => {
    expect(displayAnswer(JEPPE)).toBe('Jeppe (JD / Jungle Dil)');
    expect(displayAnswer(['Jonas'])).toBe('Jonas');
    expect(displayAnswer([])).toBe('');
  });
});

describe('hvemvarOutcome', () => {
  it('wrong and missing answers drink', () => {
    const o = hvemvarOutcome({ a: 'jeppe', b: 'Mikkel', c: 'jd' }, JEPPE, ['a', 'b', 'c', 'd']);
    expect(o.right).toEqual(['a', 'c']);
    expect(o.drinkers).toEqual(['b', 'd']);
  });
  it('ignores answers from players who left', () => {
    const o = hvemvarOutcome({ a: 'jeppe', gone: 'jeppe' }, JEPPE, ['a']);
    expect(o).toEqual({ right: ['a'], drinkers: [] });
  });
});
