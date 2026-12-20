import { describe, expect, it } from 'vitest';
import type { Card, GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { newGame } from '../game/logic';
import { nextState, resultState } from './actions';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const cards: Card[] = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, type: 'udfordring', text: `K${i}` }));
const snap = (state: GameState, votes: RoomSnapshot['votes'] = [], ps = players): RoomSnapshot => ({
  room: { host_id: 'a', state },
  players: ps,
  votes,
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
