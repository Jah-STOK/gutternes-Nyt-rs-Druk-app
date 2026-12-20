import { describe, expect, it } from 'vitest';
import { AVATAR_LIGHT, AVATAR_SAT, initials, playerColor } from './chips';

describe('chips', () => {
  it('playerColor is stable and differs for different ids', () => {
    expect(playerColor('p1')).toBe(playerColor('p1'));
    expect(playerColor('p1')).not.toBe(playerColor('p2'));
    expect(new Set(Array.from({ length: 15 }, (_, i) => playerColor(`p${i}`))).size).toBe(15);
  });
  it('initials', () => {
    expect(initials('jens-peter')).toBe('JP');
    expect(initials('Mikkel')).toBe('MI');
    expect(initials('  ')).toBe('?');
  });
  it('white text on every avatar hue has contrast >= 4.5:1', () => {
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (h: number) => {
      const s = AVATAR_SAT / 100, l = AVATAR_LIGHT / 100, a = s * Math.min(l, 1 - l);
      const f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
      return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
    };
    for (let h = 0; h < 360; h++) expect(1.05 / (lum(h) + 0.05), `hue ${h}`).toBeGreaterThanOrEqual(4.5);
  });
});
