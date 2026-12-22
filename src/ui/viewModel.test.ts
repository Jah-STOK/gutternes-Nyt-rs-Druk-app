import { describe, expect, it } from 'vitest';
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';
import {
  answersFor, canImposter, canStart, currentVotes, hostGone, hostWaitText, imposterView, isHost, joinNames, myVote, resultText, voteProgress,
} from './viewModel';

const players = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
function snap(state: Partial<GameState> = {}, votes: RoomSnapshot['votes'] = []): RoomSnapshot {
  return {
    room: { host_id: 'a', state: { phase: 'card', round: 2, deck: [], used: [], rules: [], ...state } },
    players,
    votes,
    answers: [],
  };
}

describe('viewModel', () => {
  it('isHost / canStart / canImposter', () => {
    expect(isHost(snap(), 'a')).toBe(true);
    expect(isHost(snap(), 'b')).toBe(false);
    expect(canStart(1)).toBe(false);
    expect(canStart(2)).toBe(true);
    expect(canImposter(2)).toBe(false);
    expect(canImposter(3)).toBe(true);
  });

  it('voteProgress counts only current round, current players, one per voter', () => {
    const s = snap({}, [
      { voter_id: 'a', target_id: 'b', round: 2 },
      { voter_id: 'b', target_id: 'b', round: 1 },
      { voter_id: 'zz', target_id: 'b', round: 2 },
    ]);
    expect(currentVotes(s)).toHaveLength(1);
    expect(voteProgress(s)).toMatchObject({ voted: 1, total: 3, text: '1/3 har stemt', all: false });
    const all = snap({}, players.map((p) => ({ voter_id: p.id, target_id: 'a', round: 2 })));
    expect(voteProgress(all).all).toBe(true);
  });

  it('myVote', () => {
    const s = snap({}, [{ voter_id: 'c', target_id: 'a', round: 2 }]);
    expect(myVote(s, 'c')).toBe('a');
    expect(myVote(s, 'b')).toBeUndefined();
  });

  it('joinNames / resultText', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A og B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B og C');
    expect(resultText(['A', 'B'])).toBe('A og B drikker! 🍻');
    expect(resultText(['A', 'B', 'C', 'D'])).toBe('Uafgjort – 4 spillere drikker 🍻');
    expect(resultText([])).toContain('Ingen stemte');
    expect(resultText([], 2)).toBe('Ingen drikker denne gang 🍻');
  });

  it('imposterView: caught imposter -> imposterne drikker', () => {
    const imposter = { category: 'Dyr', word: 'Hund', imposterIds: ['b'], revealed: true, voting: true };
    const s = snap({ phase: 'result', imposter, result: { loserIds: ['b'] } });
    const v = imposterView(s)!;
    expect(v.imposterNames).toEqual(['B']);
    expect(v.word).toBe('Hund');
    expect(v.headline).toBe('Imposterne drikker!');
  });

  it('imposterView: missed imposter -> alle andre drikker, falls back to votes', () => {
    const imposter = { category: 'Dyr', word: 'Hund', imposterIds: ['b'], revealed: false };
    const s = snap({ phase: 'imposter', imposter }, [
      { voter_id: 'a', target_id: 'c', round: 2 },
      { voter_id: 'b', target_id: 'c', round: 2 },
    ]);
    expect(imposterView(s)!.headline).toBe('Alle andre drikker!');
    expect(imposterView(snap())).toBeNull();
  });
});

describe('answersFor', () => {
  it('filters by round and present players', () => {
    const s = snap({ round: 2 });
    s.answers = [
      { player_id: 'a', round: 2, value: 'sandhed' },
      { player_id: 'b', round: 1, value: 'x' },
      { player_id: 'zz', round: 2, value: 'x' },
    ];
    expect(answersFor(s, 2)).toEqual([{ player_id: 'a', round: 2, value: 'sandhed' }]);
  });

  it('away players are left out of the vote count, and hostAway counts as host gone', () => {
    const s: RoomSnapshot = { ...snap({}, [{ voter_id: 'a', target_id: 'b', round: 2 }, { voter_id: 'b', target_id: 'a', round: 2 }]),
      players: [players[0], players[1], { ...players[2], away: true }] };
    expect(voteProgress(s)).toMatchObject({ voted: 2, total: 2, all: true });
    expect(hostGone(s)).toBe(false);
    expect(hostGone({ ...s, hostAway: true })).toBe(true);
    expect(hostGone({ ...s, players: players.slice(1) })).toBe(true);
  });
});

describe('hostWaitText', () => {
  const g = { kind: 'sandhed', playerId: 'a' } as const;
  it('does not tell the player on turn to wait for the host', () => {
    expect(hostWaitText(g, 'a', false)).toBe('De andre venter på dig');
    expect(hostWaitText({ kind: 'rodsort', playerId: 'a', deck: [], stage: 'farve' }, 'a', false)).toBe('De andre venter på dig');
  });
  it('says nothing extra once the choice is sent', () => {
    expect(hostWaitText(g, 'a', true)).toBeNull();
  });
  it('keeps the host line for everybody else, and after the guess', () => {
    expect(hostWaitText(g, 'b', false)).toBe('Venter på værten…');
    expect(hostWaitText({ kind: 'rodsort', playerId: 'a', deck: [], stage: 'farve', guess: 'rod', current: 'H2' }, 'a', false)).toBe('Venter på værten…');
  });
});
