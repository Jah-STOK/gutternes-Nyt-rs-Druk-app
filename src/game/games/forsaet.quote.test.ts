import { describe, expect, it } from 'vitest';
import { quoteForsaet } from './forsaet';

describe('quoteForsaet', () => {
  it('puts one pair of quotation marks around the text', () => {
    expect(quoteForsaet('Løbe en tur hver dag')).toBe('“Løbe en tur hver dag”');
  });
  it('does not double the marks when the player typed them around the whole text', () => {
    for (const t of ['"Løbe en tur"', '“Løbe en tur”', '”Løbe en tur”', '»Løbe en tur«', '„Løbe en tur“']) expect(quoteForsaet(t)).toBe('“Løbe en tur”');
  });
  it('turns marks inside the text into single ones', () => {
    expect(quoteForsaet('Holde op med at sige "bare én til"')).toBe('“Holde op med at sige ‘bare én til’”');
    expect(quoteForsaet('"Ja" og "nej"')).toBe('“‘Ja’ og ‘nej’”');
  });
  it('leaves a lone mark such as inches readable', () => {
    expect(quoteForsaet('Købe et 65" tv')).toBe('“Købe et 65" tv”');
  });
});
