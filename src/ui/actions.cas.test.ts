import { describe, expect, it, vi } from 'vitest';
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';

const h = vi.hoisted(() => ({
  readState: vi.fn(),
  setStateIf: vi.fn(),
}));
vi.mock('../net/room', async (orig) => ({
  ...(await orig<typeof import('../net/room')>()),
  readState: h.readState,
  setStateIf: h.setStateIf,
}));

import { makeActions } from './actions';

const state: GameState = { phase: 'card', round: 1, deck: [], used: [], rules: [] };
const snap: RoomSnapshot = { room: { host_id: 'a', state }, players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], votes: [], answers: [] };

describe('compare-and-set host writes', () => {
  it('settings are re-applied on the fresh state after a lost race', async () => {
    h.readState.mockResolvedValueOnce(state).mockResolvedValueOnce({ ...state, round: 2 });
    h.setStateIf.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const a = makeActions(() => 'ABCD', () => snap, () => undefined, () => undefined);
    a.setAutoSettings({ spicy: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(h.setStateIf).toHaveBeenCalledTimes(2);
    expect(h.setStateIf.mock.calls[1][1]).toMatchObject({ round: 2, settings: { spicy: true } });
    expect(h.setStateIf.mock.calls[1][2]).toEqual({ round: 2, phase: 'card' });
  });
});
