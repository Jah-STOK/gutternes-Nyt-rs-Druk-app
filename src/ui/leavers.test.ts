import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ gate: null as Promise<void> | null }));
vi.mock('../net/room', async (orig) => ({
  ...(await orig<typeof import('../net/room')>()),
  setReady: async () => { await net.gate; },
  vote: async () => { await net.gate; },
}));

import type { GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { autoReveal, flipcupResolveState, makeActions, resultState } from './actions';
import { imposterView } from './viewModel';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const shot = (st: Partial<GameState>, extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  room: { host_id: 'a', state: { phase: 'card', round: 5, deck: [], used: [], rules: [], ...st } }, players, votes: [], answers: [], ...extra,
});

beforeEach(() => { net.gate = null; });

describe('the game moves on while my tap is still being sent', () => {
  it('Klar and votes are noted for the round they were tapped in, not the one on screen when the reply arrives', async () => {
    let open = () => {};
    net.gate = new Promise((r) => { open = r; });
    let snap = shot({});
    const votes: [string, number][] = [];
    const ready: [boolean, number][] = [];
    const a = makeActions(() => 'ABCD', () => snap, (t, round) => votes.push([t, round]), () => undefined, undefined, undefined, (on, round) => ready.push([on, round]));
    a.setReady(true);
    a.vote('b');
    snap = shot({ round: 6 });
    open();
    await new Promise((r) => setTimeout(r, 5));
    expect(ready).toEqual([[true, 5]]);
    expect(votes).toEqual([['b', 5]]);
  });
});

describe('players whose phone is away or who left', () => {
  it('to sandheder: the reveal works when the teller has locked the lie and put the phone away', () => {
    const s = shot(
      { phase: 'game', game: { kind: 'tosandheder', order: ['b', 'a', 'c', 'd'], idx: 0, stage: 'tell', rounds: [5] } },
      {
        players: players.map((p) => (p.id === 'b' ? { ...p, away: true } : p)),
        answers: [['b', '2'], ['a', '2'], ['c', '1'], ['d', '3']].map(([player_id, value]) => ({ player_id, value, round: 5 })),
      },
    );
    const g = autoReveal(s)!.next().game;
    expect(g).toMatchObject({ kind: 'tosandheder', stage: 'reveal', lie: 2, guesses: { a: 2, c: 1, d: 3 } });
  });

  it('flip the cup: a landing still counts after that player has left', () => {
    const s = shot(
      { phase: 'game', game: { kind: 'flipcup', stage: 'play', teamA: ['b', 'a'], teamB: ['c', 'd'], skipped: [], round: 5 } },
      { players: players.filter((p) => p.id !== 'b'), answers: [{ player_id: 'b', round: 5, value: '1' }, { player_id: 'a', round: 5, value: '1' }] },
    );
    expect(flipcupResolveState(s)?.game).toMatchObject({ stage: 'done', winner: 'A' });
  });

  it('imposter: one who left before the result does not make the others lose', () => {
    const imposter = { category: 'x', word: 'y', imposterIds: ['b', 'z'], revealed: false, voting: true };
    const r = resultState(shot({ phase: 'imposter', imposter }, { votes: ['a', 'c', 'd'].map((voter_id) => ({ voter_id, target_id: 'b', round: 5 })) }));
    expect(r.imposter!.imposterIds).toEqual(['b']);
    expect(imposterView(shot(r))!.outcome).toBe('impostere_drikker');
  });
});
