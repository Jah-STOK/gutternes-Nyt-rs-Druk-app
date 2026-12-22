import { describe, expect, it } from 'vitest';
import { composeHvemvar, displayAnswer, hvemvarOutcome, levenshtein, matchesAnswer, normalizeName, parseHvemvar } from './hvemvar';

const KASPER = ['Kasper', 'KP', 'Kaptajn Kaos'];
const SIMON = ['Simon', 'Simen'];

describe('normalizeName', () => {
  it('lowercases, trims, strips punctuation', () => {
    expect(normalizeName('  K.P. ')).toBe('kp');
    expect(normalizeName('Kaptajn-Kaos!')).toBe('kaptajnkaos');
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
    expect(levenshtein('kasper', 'kaser')).toBe(1);
    expect(levenshtein('abc', 'abc')).toBe(0);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });
});

describe('matchesAnswer', () => {
  it.each(['kasper', 'Kasper', 'KASPER ', 'Kaser', 'Kasperr', 'kaspar', 'KP', 'kp', 'k.p.', 'K P', 'kaptajn kaos', 'Kaptajn Kaos', 'Kaptajnkaoos', 'kaptajn kaoz', 'Kaptajn-kaoss'])(
    '%s matches Kasper/KP/Kaptajn Kaos', (g) => { expect(matchesAnswer(g, KASPER)).toBe(true); });
  it.each(['', '  ', '...', 'Simon', 'K', 'kap', 'Mikkel', 'KPP', 'kaptajn', 'kaos'])(
    '%s does not match Kasper/KP/Kaptajn Kaos', (g) => { expect(matchesAnswer(g, KASPER)).toBe(false); });
  it('short answers (<4) need an exact match', () => {
    expect(matchesAnswer('jx', ['KP'])).toBe(false);
    expect(matchesAnswer('kim', ['Kim'])).toBe(true);
    expect(matchesAnswer('kam', ['Kim'])).toBe(false);
  });
  it('4–7 chars allow one typo, 8+ allow two', () => {
    expect(matchesAnswer('simom', ['Simon'])).toBe(true);
    expect(matchesAnswer('simzz', ['Simon'])).toBe(false);
    expect(matchesAnswer('christan', ['Christian'])).toBe(true);
    expect(matchesAnswer('crhistian', ['Christian'])).toBe(true);
    expect(matchesAnswer('crhistn', ['Christian'])).toBe(false);
  });
  it('Simon / Simen both accepted when both listed', () => {
    expect(matchesAnswer('Simon', SIMON)).toBe(true);
    expect(matchesAnswer('Simen', SIMON)).toBe(true);
    expect(matchesAnswer('simon hansen', SIMON)).toBe(false);
    expect(matchesAnswer('Jens', SIMON)).toBe(false);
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
    const t = composeHvemvar('Hvem tabte sin telefon i toilettet?', 'Kasper, KP , Kaptajn Kaos');
    expect(t).toBe('Hvem tabte sin telefon i toilettet? || Kasper | KP | Kaptajn Kaos');
    expect(parseHvemvar(t)).toEqual({ question: 'Hvem tabte sin telefon i toilettet?', answers: KASPER });
  });
  it('tolerates missing separator and empty parts', () => {
    expect(parseHvemvar('Bare et spørgsmål')).toEqual({ question: 'Bare et spørgsmål', answers: [] });
    expect(parseHvemvar('Q || a | | b |')).toEqual({ question: 'Q', answers: ['a', 'b'] });
    expect(parseHvemvar('Q || a || b')).toEqual({ question: 'Q', answers: ['a', '| b'.slice(2) || 'b'].filter(Boolean) });
  });
  it('displayAnswer', () => {
    expect(displayAnswer(KASPER)).toBe('Kasper (KP / Kaptajn Kaos)');
    expect(displayAnswer(['Simon'])).toBe('Simon');
    expect(displayAnswer([])).toBe('');
  });
});

describe('hvemvarOutcome', () => {
  it('wrong and missing answers drink', () => {
    const o = hvemvarOutcome({ a: 'kasper', b: 'Mikkel', c: 'kp' }, KASPER, ['a', 'b', 'c', 'd']);
    expect(o.right).toEqual(['a', 'c']);
    expect(o.drinkers).toEqual(['b', 'd']);
  });
  it('ignores answers from players who left', () => {
    const o = hvemvarOutcome({ a: 'kasper', gone: 'kasper' }, KASPER, ['a']);
    expect(o).toEqual({ right: ['a'], drinkers: [] });
  });
});
