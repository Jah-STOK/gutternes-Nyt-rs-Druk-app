import { describe, expect, it } from 'vitest';
import { initials, playerColor } from './chips';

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
});
