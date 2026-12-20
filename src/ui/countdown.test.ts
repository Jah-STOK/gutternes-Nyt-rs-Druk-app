import { describe, expect, it } from 'vitest';
import { countdownLabel, isMidnightWindow, midnightPhase, msToMidnight } from './countdown';

const d = (s: string) => new Date(s);

describe('countdown', () => {
  it('msToMidnight at 23:00 is 3600000', () => {
    expect(msToMidnight(d('2026-12-31T23:00:00'))).toBe(3600000);
  });
  it('msToMidnight at exactly 00:00 is a full day', () => {
    expect(msToMidnight(d('2027-01-01T00:00:00'))).toBe(86400000);
  });
  it('isMidnightWindow', () => {
    expect(isMidnightWindow(d('2026-12-31T23:59:30'))).toBe(true);
    expect(isMidnightWindow(d('2026-12-31T23:59:00'))).toBe(true);
    expect(isMidnightWindow(d('2026-12-31T23:58:59'))).toBe(false);
    expect(isMidnightWindow(d('2027-01-01T00:04:00'))).toBe(true);
    expect(isMidnightWindow(d('2027-01-01T00:04:59'))).toBe(true);
    expect(isMidnightWindow(d('2027-01-01T00:05:00'))).toBe(false);
    expect(isMidnightWindow(d('2026-12-31T12:00:00'))).toBe(false);
    // Only New Year, not every night.
    expect(isMidnightWindow(d('2026-12-20T23:59:30'))).toBe(false);
    expect(isMidnightWindow(d('2026-12-21T00:01:00'))).toBe(false);
  });
  it('countdownLabel', () => {
    expect(countdownLabel(d('2026-12-31T21:45:53'))).toBe('⏳ 02:14:07 til 2027');
    expect(countdownLabel(d('2026-12-20T12:00:00'))).toBe('⏳ 11 dage 12:00:00 til 2027');
    expect(countdownLabel(d('2026-12-30T12:00:00'))).toBe('⏳ 1 dag 12:00:00 til 2027');
  });
  it('countdownLabel on 1 January says Godt nytår', () => {
    expect(countdownLabel(d('2027-01-01T00:06:00'))).toBe('Godt nytår! 🎆');
    expect(countdownLabel(d('2027-01-01T23:59:59'))).toBe('Godt nytår! 🎆');
    expect(countdownLabel(d('2027-01-02T00:00:00'))).toContain('til 2028');
  });
  it('midnightPhase', () => {
    expect(midnightPhase(d('2026-12-31T23:59:00'))).toEqual({ kind: 'seconds', left: 60 });
    expect(midnightPhase(d('2026-12-31T23:59:59'))).toEqual({ kind: 'seconds', left: 1 });
    expect(midnightPhase(d('2027-01-01T00:00:00'))).toEqual({ kind: 'fireworks' });
    expect(midnightPhase(d('2027-01-01T00:05:00'))).toEqual({ kind: 'none' });
    expect(midnightPhase(d('2026-12-31T20:00:00'))).toEqual({ kind: 'none' });
  });
});
