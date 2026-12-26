import { beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ gate: null as Promise<void> | null, fail: false }));
vi.mock('../net/room', async (orig) => ({
  ...(await orig<typeof import('../net/room')>()),
  setReady: async () => { await net.gate; if (net.fail) throw new Error('nej'); },
  vote: async () => { await net.gate; },
}));

import type { GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { autoReveal, flipcupResolveState, forsaetGaetState, makeActions, resultState } from './actions';
import { imposterView } from './viewModel';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const shot = (st: Partial<GameState>, extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  room: { host_id: 'a', state: { phase: 'card', round: 5, deck: [], used: [], rules: [], ...st } }, players, votes: [], answers: [], ...extra,
});

beforeEach(() => { net.gate = null; net.fail = false; });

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
    expect(new Set(ready.map(String))).toEqual(new Set(['true,5']));
    expect(votes).toEqual([['b', 5]]);
  });
});

describe('Klar on a slow connection', () => {
  const tap = () => {
    const ready: boolean[] = [];
    const a = makeActions(() => 'ABCD', () => shot({}), () => undefined, () => undefined, undefined, undefined, (on) => ready.push(on));
    return { a, ready };
  };
  it('shows at once, before the database has answered', () => {
    net.gate = new Promise(() => {});
    const { a, ready } = tap();
    a.setReady(true);
    expect(ready).toEqual([true]);
  });
  it('goes back if the write fails', async () => {
    vi.stubGlobal('Node', class {});
    vi.stubGlobal('document', { createElement: () => ({ append() {}, remove() {}, setAttribute() {} }), createTextNode: () => ({}), body: { append() {} } });
    net.fail = true;
    const { a, ready } = tap();
    a.setReady(true);
    await new Promise((r) => setTimeout(r, 5));
    vi.unstubAllGlobals();
    expect(ready).toEqual([true, false]);
  });
  it('a slow reply never overrules a newer tap', async () => {
    let open = () => {};
    net.gate = new Promise((r) => { open = r; });
    const { a, ready } = tap();
    a.setReady(true);
    a.setReady(false);
    open();
    await new Promise((r) => setTimeout(r, 5));
    expect(ready[ready.length - 1]).toBe(false);
    expect(ready.slice(2)).not.toContain(true);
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

describe('nytårsforsæt from a phone that went away', () => {
  const skriv = (ids: string[]) => shot(
    { phase: 'game', game: { kind: 'forsaet', stage: 'skriv', order: [], index: 0 } as unknown as GameState['game'] },
    { players: ids.map((id) => ({ id, name: id, away: id === 'd' })), answers: ids.map((id) => ({ player_id: id, round: 5, value: 'x' })) },
  );
  it('is still read aloud, and three writers are enough even if one is away', () => {
    const order = (s: RoomSnapshot) => (forsaetGaetState(s).game as unknown as { order: string[] }).order.slice().sort();
    expect(order(skriv(['a', 'b', 'c', 'd']))).toEqual(['a', 'b', 'c', 'd']);
    expect(order(skriv(['a', 'b', 'd']))).toEqual(['a', 'b', 'd']);
  });
});
