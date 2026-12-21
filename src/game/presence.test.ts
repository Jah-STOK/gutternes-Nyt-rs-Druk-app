import { describe, expect, it } from 'vitest';
import { AWAY_MS, HOST_AWAY_MS, PRUNE_MS, computeOffset, eligible, hostIsAway, isAway, markAway, settlePresence, shouldPrune, AUTO_CLAIM_MS, claimCandidate, takeoverStep } from './presence';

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
  it('flags players relative to the given (server-adjusted) now', () => {
    const rows = [
      { id: 'a', name: 'A', last_seen: iso(-5) },
      { id: 'b', name: 'B', last_seen: iso(-50) },
      { id: 'c', name: 'C', last_seen: iso(-70) },
    ];
    expect(markAway(rows, T).map((p) => !!p.away)).toEqual([false, false, true]);
  });
  it('keeps old-client rows present and strips last_seen', () => {
    const out = markAway([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', last_seen: null }], T);
    expect(out).toEqual([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  });
});

describe('computeOffset', () => {
  it('uses the midpoint of the round trip', () => {
    // server says T at local midpoint (T-5000 + T-3000)/2 = T-4000 → server is 4 s ahead
    expect(computeOffset(T - 5000, T - 3000, iso(0))).toBe(4000);
  });
  it('returns undefined for void/invalid results', () => {
    expect(computeOffset(0, 10, null)).toBeUndefined();
    expect(computeOffset(0, 10, 'nonsense')).toBeUndefined();
  });
});

describe('settlePresence', () => {
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', away: true }];
  it('shows everybody as present during the grace period', () => {
    const r = settlePresence(players, true, { graceUntil: T + 1000, hostAwaySince: null }, T);
    expect(r.players.some((p) => p.away)).toBe(false);
    expect(r.hostAway).toBe(false);
  });
  it('shows the host banner only after hostAway held for 10 s', () => {
    const st = { graceUntil: 0, hostAwaySince: null as number | null };
    let r = settlePresence(players, true, st, T);
    expect(r.hostAway).toBe(false);
    r = settlePresence(players, true, r.state, T + 9_000);
    expect(r.hostAway).toBe(false);
    r = settlePresence(players, true, r.state, T + 10_000);
    expect(r.hostAway).toBe(true);
    expect(r.players[1].away).toBe(true);
    r = settlePresence(players, false, r.state, T + 11_000);
    expect(r.hostAway).toBe(false);
    expect(r.state.hostAwaySince).toBeNull();
  });
  it('restarts the hold timer after grace', () => {
    const r = settlePresence(players, true, { graceUntil: T + 5000, hostAwaySince: null }, T);
    expect(r.state.hostAwaySince).toBeNull();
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
  const rows = [{ id: 'h', name: 'H', last_seen: iso(-HOST_AWAY_MS / 1000 - 5) }, { id: 'a', name: 'A', last_seen: iso(-3) }];
  it('is true when host was last seen >30 s ago', () => expect(hostIsAway(rows, 'h', T)).toBe(true));
  it('is false for a fresh host, a missing host row or an old-client host', () => {
    expect(hostIsAway(rows, 'a', T)).toBe(false);
    expect(hostIsAway(rows, 'zzz', T)).toBe(false);
    expect(hostIsAway([{ id: 'h', name: 'H' }, rows[1]], 'h', T)).toBe(false);
  });
});

describe('shouldPrune', () => {
  it('prunes only after 10 minutes', () => {
    expect(shouldPrune(T - PRUNE_MS + 1000, T)).toBe(false);
    expect(shouldPrune(T - PRUNE_MS - 1, T)).toBe(true);
    expect(shouldPrune(undefined, T)).toBe(false);
  });
});

describe('automatic host takeover', () => {
  const ps = [
    { id: 'host', name: 'H' },
    { id: 'b', name: 'B', away: true },
    { id: 'c', name: 'C', closing: true },
    { id: 'd', name: 'D' },
    { id: 'a', name: 'A' },
  ];
  it('picks the earliest joined player who is here, never the old host', () => {
    expect(claimCandidate(ps, 'host')).toBe('d');
    expect(claimCandidate(ps.slice(0, 3), 'host')).toBeUndefined();
  });
  it('claims only after an unbroken wait', () => {
    expect(takeoverStep(null, true, null, 1000)).toEqual({ since: 1000, claim: false });
    expect(takeoverStep(1000, true, null, 1000 + AUTO_CLAIM_MS - 1).claim).toBe(false);
    expect(takeoverStep(1000, true, null, 1000 + AUTO_CLAIM_MS).claim).toBe(true);
    expect(takeoverStep(1000, false, null, 99_000)).toEqual({ since: null, claim: false });
  });
  it('counts from when the host was first seen as away', () => {
    expect(takeoverStep(null, true, 5000, 15_000)).toEqual({ since: 5000, claim: false });
  });
  it('markAway flags closing rows', () => {
    expect(markAway([{ id: 'c', name: 'C', closing_at: '2026-01-01T00:00:00Z' }], 0)).toEqual([{ id: 'c', name: 'C', closing: true }]);
  });
});
