import { describe, expect, it } from 'vitest';
import type { Card, GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { newGame } from '../game/logic';
import { nextState, resultState, sandhedResolveState, sandhedSkipState } from './actions';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const cards: Card[] = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, type: 'udfordring', text: `K${i}` }));
const snap = (state: GameState, votes: RoomSnapshot['votes'] = [], ps = players): RoomSnapshot => ({
  room: { host_id: 'a', state },
  players: ps,
  votes,
  answers: [],
});
const base = (): GameState => ({ ...newGame(cards), phase: 'card', round: 3 });
const v = (voter: string, target: string, round = 3) => ({ voter_id: voter, target_id: target, round });

describe('resultState', () => {
  it('mest: all tied top voted are losers, only current round counts', () => {
    const s = resultState(snap(base(), [v('a', 'b'), v('b', 'c'), v('c', 'b'), v('d', 'c'), v('a', 'd', 2)]));
    expect(s.phase).toBe('result');
    expect(s.result!.loserIds.sort()).toEqual(['b', 'c']);
  });

  it('mest: zero votes gives empty losers', () => {
    expect(resultState(snap(base())).result).toEqual({ loserIds: [] });
  });

  it('imposter: picks top-N voted (N = imposter count) and reveals', () => {
    const imposter = { category: 'x', word: 'y', imposterIds: ['a', 'b'], revealed: false, voting: true };
    const s = resultState(snap({ ...base(), phase: 'imposter', imposter }, [v('a', 'c'), v('b', 'c'), v('c', 'd'), v('d', 'a')]));
    expect(s.phase).toBe('result');
    expect(s.imposter!.revealed).toBe(true);
    expect(s.result!.loserIds).toHaveLength(2);
    expect(s.result!.loserIds[0]).toBe('c');
  });
});

describe('nextState', () => {
  it('draws a normal card', () => {
    const s = nextState(snap(base()), cards);
    expect(s.phase).toBe('card');
    expect(s.round).toBe(4);
  });

  it('starts imposter when next round is a multiple of 10 and >=3 players', () => {
    const s = nextState(snap({ ...base(), round: 9 }), cards);
    expect(s.phase).toBe('imposter');
    expect(s.round).toBe(10);
    expect(s.imposter).toBeDefined();
  });

  it('does not auto-imposter with 2 players', () => {
    const s = nextState(snap({ ...base(), round: 9 }, [], players.slice(0, 2)), cards);
    expect(s.phase).toBe('card');
  });
});

describe('games in actions', () => {
  it('imposter beats game on round 70', () => {
    const s = nextState(snap({ ...base(), round: 69 }), cards);
    expect(s.phase).toBe('imposter');
  });
  it('round 7 auto-starts an implemented game; other rounds draw cards', () => {
    expect(nextState(snap({ ...base(), round: 6 }), cards).phase).toBe('game');
    expect(nextState(snap({ ...base(), round: 7 }), cards).phase).toBe('card');
  });
  it('sandhedResolveState: only after the chosen player answered', () => {
    const st: GameState = { ...base(), phase: 'game', round: 5, game: { kind: 'sandhed', playerId: 'b' } };
    expect(sandhedResolveState(snap(st))).toBeNull();
    const s = snap(st);
    s.answers = [{ player_id: 'c', round: 5, value: 'sandhed' }];
    expect(sandhedResolveState(s)).toBeNull();
    s.answers = [{ player_id: 'b', round: 5, value: 'sandhed' }];
    const r = sandhedResolveState(s)!;
    expect(r.game).toMatchObject({ kind: 'sandhed', choice: 'sandhed' });
    expect(sandhedResolveState({ ...snap(r), answers: s.answers })).toBeNull();
  });
  it('sandhedSkipState picks someone else and bumps round', () => {
    const st: GameState = { ...base(), phase: 'game', round: 5, game: { kind: 'sandhed', playerId: 'b' } };
    const r = sandhedSkipState(snap(st));
    expect(r.round).toBe(6);
    expect(r.game).toMatchObject({ kind: 'sandhed' });
    expect((r.game as { playerId: string }).playerId).not.toBe('b');
  });
});
