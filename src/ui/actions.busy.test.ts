import { describe, expect, it, vi } from 'vitest';

// The phone's own id (no localStorage in the tests).
vi.mock('../net/identity', async (orig) => ({ ...(await orig<typeof import('../net/identity')>()), getPlayerId: () => 'me' }));
import type { RoomSnapshot } from '../net/room';

const h = vi.hoisted(() => ({
  release: (() => undefined) as () => void,
  voteFn: vi.fn(async () => undefined),
  claimFn: vi.fn(async () => undefined),
}));
vi.mock('../net/room', async (orig) => ({
  ...(await orig<typeof import('../net/room')>()),
  setStateIf: vi.fn(() => new Promise<boolean>((r) => { h.release = () => r(true); })),
  vote: h.voteFn,
  claimHost: h.claimFn,
}));

import { makeActions } from './actions';

const snap: RoomSnapshot = {
  room: { host_id: 'a', state: { phase: 'card', round: 1, deck: [], used: [], rules: [] } },
  players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
  votes: [],
  answers: [],
};

describe('busy guard', () => {
  it('a vote and claimHost while a host write is in flight still go through', async () => {
    const busyLog: boolean[] = [];
    const a = makeActions(() => 'ABCD', () => snap, () => undefined, () => undefined, (b) => busyLog.push(b));
    a.showResult();
    a.showResult(); // second tap is ignored
    expect(busyLog).toEqual([true]);
    a.vote('b');
    a.claimHost();
    await Promise.resolve();
    expect(h.voteFn).toHaveBeenCalledTimes(1);
    expect(h.claimFn).toHaveBeenCalledTimes(1);
    h.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(busyLog).toEqual([true, false]);
  });
});
