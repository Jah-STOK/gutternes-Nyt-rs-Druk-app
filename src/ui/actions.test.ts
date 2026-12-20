import { describe, expect, it } from 'vitest';
import type { Card, GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { newGame } from '../game/logic';
import { nextState, quizRevealState, resultState, sandhedResolveState, sandhedSkipState } from './actions';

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

describe('rødsort/kongen host transitions', () => {
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const snapWith = (game: GameState['game'], answers: { player_id: string; round: number; value: string }[] = []) => ({
    room: { host_id: 'a', state: { phase: 'game', round: 8, deck: [], used: [], rules: [], game } as GameState },
    players, votes: [], answers,
  });
  const rs = { kind: 'rodsort' as const, playerId: 'b', deck: ['H5', 'S9', 'C2'], stage: 'farve' as const };

  it('resolves once the chosen player answered', async () => {
    const { rodsortResolveState } = await import('./actions');
    expect(rodsortResolveState(snapWith(rs))).toBeNull();
    expect(rodsortResolveState(snapWith(rs, [{ player_id: 'c', round: 8, value: 'rod' }]))).toBeNull();
    expect(rodsortResolveState(snapWith(rs, [{ player_id: 'b', round: 7, value: 'rod' }]))).toBeNull();
    expect(rodsortResolveState(snapWith(rs, [{ player_id: 'b', round: 8, value: 'hoj' }]))).toBeNull();
    const s = rodsortResolveState(snapWith(rs, [{ player_id: 'b', round: 8, value: 'rod' }]));
    expect(s?.game).toMatchObject({ current: 'H5', correct: true, stage: 'hojlav' });
    // already resolved → null (resolve-once)
    expect(rodsortResolveState(snapWith(s!.game, [{ player_id: 'b', round: 8, value: 'rod' }]))).toBeNull();
  });
  it('next/skip bumps the round and picks another player', async () => {
    const { rodsortNextState, rodsortContinueState } = await import('./actions');
    const n = rodsortNextState(snapWith(rs));
    expect(n.round).toBe(9);
    expect(n.game).toMatchObject({ stage: 'farve' });
    expect((n.game as { playerId: string }).playerId).not.toBe('b');
    const c = rodsortContinueState(snapWith({ ...rs, current: 'H5', guess: 'rod', correct: true }));
    expect(c.round).toBe(9);
    expect(c.game).toMatchObject({ playerId: 'b', stage: 'hojlav', prev: 'H5' });
  });
  it('forsaet: gæt needs 3 writers, uses new round and keeps writeRound', async () => {
    const { forsaetGaetState, forsaetRevealState, forsaetNextState } = await import('./actions');
    const f = { kind: 'forsaet' as const, stage: 'skriv' as const, order: [], index: 0 };
    expect(() => forsaetGaetState(snapWith(f, [{ player_id: 'a', round: 8, value: 'x' }]))).toThrow();
    const s = forsaetGaetState(snapWith(f, ['a', 'b', 'c'].map((id) => ({ player_id: id, round: 8, value: 'x' }))));
    expect(s.round).toBe(9);
    expect(s.game).toMatchObject({ stage: 'gaet', index: 0, writeRound: 8 });
    const r = forsaetRevealState(snapWith(s.game));
    expect((r.game as { stage: string }).stage).toBe('svar');
    const n = forsaetNextState(snapWith(r.game));
    expect(n.round).toBe(9);
    expect(n.game).toMatchObject({ stage: 'gaet', index: 1 });
  });
  it('quiz: reveal then next adds a round', async () => {
    const { quizRevealState, quizNextState } = await import('./actions');
    const q = { kind: 'quiz' as const, qIndex: 0, questionIds: [1, 2], rounds: [8], reveal: false };
    const r = quizRevealState(snapWith(q));
    expect((r.game as { reveal: boolean }).reveal).toBe(true);
    const n = quizNextState(snapWith(r.game));
    expect(n.round).toBe(9);
    expect(n.game).toMatchObject({ qIndex: 1, reveal: false, rounds: [8, 9] });
  });
  it('kongenDrawState draws a card', async () => {
    const { kongenDrawState } = await import('./actions');
    const s = kongenDrawState(snapWith({ kind: 'kongen', deck: ['SK', 'H2'], drawn: [], kings: 0 }));
    expect(s.game).toMatchObject({ current: 'SK', kings: 1 });
  });
});

describe('cadence on drawn-card counter', () => {
  const ps5 = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id }));
  it('missing cards falls back to round (v1 compat)', () => {
    expect(nextState(snap({ ...base(), round: 6 }), cards).phase).toBe('game');
  });
  it('mini-game rounds do not shift the rhythm: back to cards after auto-game draws a normal card', () => {
    let st = nextState(snap({ ...base(), round: 6, cards: 6 }), cards);
    expect(st.phase).toBe('game');
    expect(st.cards).toBe(7);
    st = { ...st, round: st.round + 5 }; // skips etc. bump round
    const back = nextState(snap(st), cards);
    expect(back.phase).toBe('card');
    expect(back.cards).toBe(8);
  });
  it('imposter still comes at the 10th drawn card despite inflated rounds', () => {
    const s = nextState(snap({ ...base(), round: 25, cards: 9 }, [], ps5), cards);
    expect(s.phase).toBe('imposter');
    expect(s.cards).toBe(10);
  });
  it('normal draw increments cards', () => {
    expect(nextState(snap({ ...base(), round: 3, cards: 2 }), cards).cards).toBe(3);
  });
});

describe('quiz reveal', () => {
  const quiz = (reveal: boolean, extra = {}) =>
    ({ ...base(), phase: 'game', round: 8, game: { kind: 'quiz', qIndex: 0, questionIds: [0, 1], rounds: [8], reveal, ...extra } }) as GameState;
  it('locks the answers present at reveal', () => {
    const s = snap(quiz(false));
    s.answers = [{ player_id: 'a', round: 8, value: '1' }, { player_id: 'b', round: 7, value: '2' }, { player_id: 'c', round: 8, value: 'zzz' }];
    const r = quizRevealState(s);
    expect(r.game).toMatchObject({ reveal: true, picks: [{ a: '1' }] });
  });
  it('quizNext may skip a question that no longer exists', async () => {
    const { quizNextState } = await import('./actions');
    const missing = quiz(false, { questionIds: [9999, 1] });
    expect(quizNextState(snap(missing)).game).toMatchObject({ qIndex: 1 });
    expect(() => quizNextState(snap(quiz(false)))).toThrow();
  });
  it('throws on double reveal', () => {
    expect(() => quizRevealState(snap(quiz(true)))).toThrow();
  });
});
