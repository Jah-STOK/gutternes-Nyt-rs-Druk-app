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

  const pick = async (fresh: GameState) => {
    h.setStateIf.mockReset().mockResolvedValueOnce(false).mockResolvedValue(true);
    h.readState.mockReset().mockResolvedValue(fresh);
    const four = { ...snap, players: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id })) };
    makeActions(() => 'ABCD', () => four, () => undefined, () => undefined).playGame('kongen');
    await new Promise((r) => setTimeout(r, 0));
    return h.setStateIf.mock.calls;
  };

  it('a game picked in the menu still starts when the card changed in the same moment', async () => {
    for (const phase of ['card', 'result'] as const) {
      const calls = await pick({ ...state, phase, round: 2, seq: 7 });
      expect(calls).toHaveLength(2);
      expect(calls[1][1]).toMatchObject({ phase: 'game', game: { kind: 'kongen' } });
      expect(calls[1][2]).toEqual({ round: 2, phase, seq: 7 });
    }
  });

  it('a game picked in the menu never replaces a game or imposter round that just started, or an ended game', async () => {
    for (const phase of ['game', 'imposter', 'ended'] as const) expect(await pick({ ...state, phase, round: 2 })).toHaveLength(1);
  });
});
