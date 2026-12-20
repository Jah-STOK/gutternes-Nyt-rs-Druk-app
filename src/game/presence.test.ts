import { describe, expect, it } from 'vitest';
import { AWAY_MS, HOST_AWAY_MS, PRUNE_MS, eligible, hostIsAway, isAway, markAway, shouldPrune } from './presence';

const T = Date.parse('2026-12-20T20:00:00Z');
const iso = (offsetSec: number) => new Date(T + offsetSec * 1000).toISOString();

describe('isAway', () => {
  it('is away only when older than the limit relative to the reference', () => {
    expect(isAway(T - 59_000, T)).toBe(false);
    expect(isAway(T - AWAY_MS - 1, T)).toBe(true);
  });
  it('players without last_seen (old clients) count as present', () => {
    expect(isAway(undefined, T)).toBe(false);
  });
});

describe('markAway', () => {
  it('flags players relative to the freshest last_seen, not the local clock', () => {
    // all timestamps are hours "in the future" of the reader – skew must not matter
    const rows = [
      { id: 'a', name: 'A', last_seen: iso(100) },
      { id: 'b', name: 'B', last_seen: iso(50) },
      { id: 'c', name: 'C', last_seen: iso(0) },
    ];
    expect(markAway(rows).map((p) => !!p.away)).toEqual([false, false, true]);
  });
  it('keeps old-client rows present and strips last_seen', () => {
    const out = markAway([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', last_seen: null }]);
    expect(out).toEqual([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  });
});

describe('eligible', () => {
  it('drops away players', () => {
    const ps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', away: true }];
    expect(eligible(ps).map((p) => p.id)).toEqual(['a']);
  });
  it('falls back to everybody when all are away', () => {
    const ps = [{ id: 'a', name: 'A', away: true }];
    expect(eligible(ps)).toHaveLength(1);
  });
});

describe('hostIsAway', () => {
  const rows = [{ id: 'h', name: 'H', last_seen: iso(0) }, { id: 'a', name: 'A', last_seen: iso(HOST_AWAY_MS / 1000 + 5) }];
  it('is true when host is >30 s behind the freshest player', () => expect(hostIsAway(rows, 'h')).toBe(true));
  it('is false for a fresh host, a missing host row or an old-client host', () => {
    expect(hostIsAway(rows, 'a')).toBe(false);
    expect(hostIsAway(rows, 'zzz')).toBe(false);
    expect(hostIsAway([{ id: 'h', name: 'H' }, rows[1]], 'h')).toBe(false);
  });
});

describe('shouldPrune', () => {
  it('prunes only after 10 minutes', () => {
    expect(shouldPrune(T - PRUNE_MS + 1000, T)).toBe(false);
    expect(shouldPrune(T - PRUNE_MS - 1, T)).toBe(true);
    expect(shouldPrune(undefined, T)).toBe(false);
  });
});
