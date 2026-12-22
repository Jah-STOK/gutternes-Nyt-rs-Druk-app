import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';

/** One room in memory with the same rules as the database: a write only lands if the guard still holds. */
const db = vi.hoisted(() => ({ state: null as unknown as Record<string, any>, writes: 0 }));
vi.mock('../net/room', async (orig) => ({
  ...(await orig<typeof import('../net/room')>()),
  readState: async () => structuredClone(db.state),
  setState: async (_c: string, s: object) => { db.state = structuredClone(s); db.writes++; },
  setStateIf: async (_c: string, s: object, g: { round: number; phase: string; seq?: number }) => {
    if (db.state.round !== g.round || db.state.phase !== g.phase || db.state.seq !== g.seq) return false;
    db.state = { ...structuredClone(s), seq: (g.seq ?? 0) + 1 };
    db.writes++;
    return true;
  },
}));
vi.mock('../net/cards', async (orig) => ({ ...(await orig<typeof import('../net/cards')>()), loadCustomCards: async () => undefined }));

import { makeActions } from './actions';

const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const shot = (): RoomSnapshot => ({ room: { host_id: 'a', state: structuredClone(db.state) as GameState }, players, votes: [], answers: [] });
const settle = () => new Promise((r) => setTimeout(r, 5));
const acts = (snap: RoomSnapshot) => makeActions(() => 'ABCD', () => snap, () => undefined, () => undefined);

beforeEach(() => { db.state = { phase: 'lobby', round: 0, deck: [], used: [], rules: [] }; db.writes = 0; });

describe('host buttons on an old picture of the game', () => {
  it('a second tap before the screen has updated changes nothing', async () => {
    const a = acts(shot());
    a.playGame('sandhed');
    await settle();
    const after = structuredClone(db.state);
    a.playGame('sandhed');
    await settle();
    expect(db.state).toEqual(after);
    expect(db.writes).toBe(1);
  });

  it('a second "Træk kort" does not draw again or redo the first draw', async () => {
    acts(shot()).playGame('kongen');
    await settle();
    const a = acts(shot());
    a.kongenDraw();
    await settle();
    const after = structuredClone(db.state);
    expect(after.game.drawn).toHaveLength(1);
    a.kongenDraw();
    await settle();
    expect(db.state).toEqual(after);
    expect(db.writes).toBe(2);
  });

  it('a setting saved a moment before "Start" is kept, and the tap still works', async () => {
    const old = shot();
    db.state = { ...db.state, seq: 1, settings: { level: 'hygge' } };
    acts(old).start();
    await settle();
    expect(db.state.round).toBe(1);
    expect(db.state.settings).toEqual({ level: 'hygge' });
  });

  it('settings are saved every time, not only the first', async () => {
    const a = acts(shot());
    a.setAutoSettings({ spicy: true });
    await settle();
    a.setAutoSettings({ level: 'hygge' });
    await settle();
    expect(db.state.settings).toEqual({ spicy: true, level: 'hygge' });
  });
});
