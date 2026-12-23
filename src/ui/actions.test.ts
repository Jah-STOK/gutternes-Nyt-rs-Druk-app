import { describe, expect, it } from 'vitest';
import type { Card, GameState, Player } from '../game/types';
import type { RoomSnapshot } from '../net/room';
import { newGame } from '../game/logic';
import { drikhvisAgainState, drikhvisNextState, drikhvisPauseState, nextState, quizRevealState, resultState, sandhedResolveState, sandhedSkipState } from './actions';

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
    const s = nextState(snap(base()), cards, () => 0.99);
    expect(s.phase).toBe('card');
    expect(s.round).toBe(4);
  });

  it('imposter roll hits → imposter round, cards counter and cooldown marker set', () => {
    const s = nextState(snap(base()), cards, () => 0);
    expect(s.phase).toBe('imposter');
    expect(s.cards).toBe(4);
    expect(s.lastAutoCard).toBe(4);
  });

  it('does not auto-imposter with 2 players', () => {
    const s = nextState(snap(base(), [], players.slice(0, 2)), cards, () => 0.9);
    expect(s.phase).toBe('card');
  });
});

describe('games in actions', () => {
  it('imposter roll beats the game roll', () => {
    expect(nextState(snap(base()), cards, () => 0).phase).toBe('imposter');
  });
  it('game roll hits → an enabled game starts; misses draw cards', () => {
    const r = [0.9, 0.01, 0];
    let i = 0;
    const s = nextState(snap(base()), cards, () => r[i++] ?? 0);
    expect(s.phase).toBe('game');
    expect(s.lastAutoGame).toBe(s.game!.kind);
    expect(nextState(snap(base()), cards, () => 0.99).phase).toBe('card');
  });
  it('settings Fra: never auto', () => {
    const st = { ...base(), settings: { autoChance: 0, imposterChance: 0 } };
    expect(nextState(snap(st), cards, () => 0).phase).toBe('card');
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
  it('skipping the last player goes back to the cards', async () => {
    const { rodsortNextState } = await import('./actions');
    const n = rodsortNextState(snapWith({ ...rs, played: players.map((p) => p.id).filter((id) => id !== 'b') }));
    expect(n.phase).not.toBe('game');
    expect(n.round).toBe(9);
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
  it('cooldown blocks an auto event right after one', () => {
    const st = { ...base(), cards: 6, lastAutoCard: 5 };
    expect(nextState(snap(st, [], ps5), cards, () => 0).phase).toBe('card');
  });
  it('mini-game rounds do not shift the counter: normal draw after auto-game increments cards by 1', () => {
    let st = nextState(snap({ ...base(), cards: 6 }), cards, (() => { const r = [0.9, 0, 0]; let i = 0; return () => r[i++] ?? 0; })());
    expect(st.phase).toBe('game');
    expect(st.cards).toBe(7);
    st = { ...st, round: st.round + 5 };
    const back = nextState(snap(st), cards, () => 0);
    expect(back.phase).toBe('card');
    expect(back.cards).toBe(8);
  });
  it('normal draw increments cards', () => {
    expect(nextState(snap({ ...base(), round: 3, cards: 2 }), cards, () => 0.99).cards).toBe(3);
  });
});

describe('B1: back to cards after a game', () => {
  it('never triggers an auto event and restarts the cooldown', async () => {
    const { backToCardsState } = await import('./actions');
    const st = { ...base(), phase: 'game' as const, cards: 6, lastAutoCard: 7, game: { kind: 'kongen' as const, deck: [], drawn: [], kings: 0 } };
    const b = backToCardsState(snap(st), cards, () => 0);
    expect(b.phase).toBe('card');
    expect(b.lastAutoCard).toBe(b.cards);
    // the next three normal draws are protected even with rolls that always hit
    let cur = b;
    for (let i = 0; i < 3; i++) {
      cur = nextState(snap(cur), cards, () => 0);
      expect(cur.phase).toBe('card');
    }
    expect(nextState(snap(cur), cards, () => 0).phase).not.toBe('card');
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

describe('drikhvis state', () => {
  const dh = (over: Partial<import('../game/games/types').DrikhvisRound> = {}): GameState => ({
    ...base(), phase: 'game', game: { kind: 'drikhvis', stage: 'play', ids: [1, 2, 3], idx: 0, startedAt: 1000, ...over } });
  it('next bumps round (so a stale auto-advance is dropped) and moves on', () => {
    const s = drikhvisNextState(snap(dh()), 7000);
    expect(s.round).toBe(4);
    expect(s.game).toMatchObject({ idx: 1, startedAt: 7000 });
  });
  it('pause toggles and bumps round', () => {
    const p = drikhvisPauseState(snap(dh()), 3000);
    expect(p.round).toBe(4);
    expect(p.game).toMatchObject({ paused: true, elapsedMs: 2000 });
    const r = drikhvisPauseState(snap(p), 9000);
    expect(r.game).toMatchObject({ startedAt: 7000 });
  });
  it('again starts a fresh round with unused statements', () => {
    const s = drikhvisAgainState(snap({ ...dh(), drikhvisUsed: [0, 1, 2] }), () => 0.3, 5000);
    if (s.game?.kind !== 'drikhvis') throw new Error();
    expect(s.game).toMatchObject({ stage: 'play', idx: 0, startedAt: 5000 });
    expect(s.game.ids.some((i) => [0, 1, 2].includes(i))).toBe(false);
  });
  it('throws outside a drikhvis round', () => {
    expect(() => drikhvisNextState(snap(base()))).toThrow();
  });
});

describe('hvemvarRevealState', () => {
  const card: Card = { id: 'c-1-a', type: 'hvemvar', text: 'Hvem tabte sin telefon i toilettet? || Kasper | KP | Kaptajn Kaos' };
  const st = (phase: GameState['phase'] = 'card'): GameState => ({ ...base(), phase, current: { card, text: card.text, targets: [] } });
  it('locks answers from present players of this round only and lists drinkers', async () => {
    const { hvemvarRevealState } = await import('./actions');
    const s = snap(st());
    s.answers = [
      { player_id: 'a', round: 3, value: 'kasper' }, { player_id: 'b', round: 3, value: 'Mikkel' },
      { player_id: 'c', round: 2, value: 'kp' }, { player_id: 'zz', round: 3, value: 'kp' },
    ];
    const r = hvemvarRevealState(s);
    expect(r.phase).toBe('result');
    expect(r.current!.answers).toEqual({ a: 'kasper', b: 'Mikkel' });
    expect(r.result!.loserIds.sort()).toEqual(['b', 'c', 'd']);
  });
  it('throws unless a hvemvar card is open for answers', async () => {
    const { hvemvarRevealState } = await import('./actions');
    expect(() => hvemvarRevealState(snap(st('result')))).toThrow();
    expect(() => hvemvarRevealState(snap(base()))).toThrow();
  });
});

describe('Klar ✓ auto-advance', () => {
  const ready = (ids: string[], round = 3) => ids.map((player_id) => ({ player_id, round }));
  const card = (type: 'udfordring' | 'mest') => ({ card: { id: 'x', type, text: 't' }, text: 't', targets: [] });
  const withReady = (state: GameState, r: { player_id: string; round: number }[]): RoomSnapshot => ({ ...snap(state), ready: r });

  it('fires only when everybody eligible is ready, and the key is per round+phase+step', async () => {
    const { autoStep } = await import('./actions');
    const { readyProgress } = await import('../game/advance');
    const s = withReady({ ...base(), current: card('udfordring') }, ready(['a', 'b', 'c']));
    expect(autoStep(s, readyProgress(s.players, s.ready!, 3))).toBeNull();
    const s2 = withReady({ ...base(), current: card('udfordring') }, ready(['a', 'b', 'c', 'd']));
    const step = autoStep(s2, readyProgress(s2.players, s2.ready!, 3))!;
    expect(step.key).toBe('3:card:next');
    expect(step.next().round).toBe(4);
  });

  it('imposter intro → vote bumps the round so the intro taps do not carry over', async () => {
    const { imposterVoteState } = await import('./actions');
    const im = { category: 'c', word: 'w', imposterIds: ['a'], revealed: false };
    const s = imposterVoteState(snap({ ...base(), phase: 'imposter', imposter: im }));
    expect(s.round).toBe(4);
    expect(s.imposter?.voting).toBe(true);
  });

  it('autoReveal waits for all answers and locks them like the host button', async () => {
    const { autoReveal } = await import('./actions');
    const hv = { card: { id: 'h', type: 'hvemvar' as const, text: 'Q? || Kasper' }, text: 'Q? || Kasper', targets: [] };
    const state = { ...base(), current: hv };
    const mk = (ids: string[]): RoomSnapshot => ({ ...snap(state), answers: ids.map((player_id) => ({ player_id, round: 3, value: 'Kasper' })) });
    expect(autoReveal(mk(['a', 'b', 'c']))).toBeNull();
    const step = autoReveal(mk(['a', 'b', 'c', 'd']))!;
    expect(step.next().phase).toBe('result');
  });
});

describe('giv card (Del ud) host states', () => {
  const giv = { playerId: 'a', sips: 3 };
  const cur = { card: { id: 'giv-1', type: 'giv' as const, text: 't' }, text: 't', targets: ['a'], giv };
  const s0 = (value?: string): RoomSnapshot => ({
    ...snap({ ...base(), current: cur }),
    answers: value ? [{ player_id: 'a', round: 3, value }] : [],
  });
  it('locks a valid split sent by the chosen player only', async () => {
    const { givResolveState } = await import('./actions');
    expect(givResolveState(s0())).toBeNull();
    expect(givResolveState(s0('b:1'))).toBeNull(); // wrong total
    expect(givResolveState(s0('a:3'))).toBeNull(); // to yourself
    const st = givResolveState(s0('b:2,c:1'))!;
    expect(st.current!.giv!.split).toEqual({ b: 2, c: 1 });
    expect(st.round).toBe(3);
    const other: RoomSnapshot = { ...s0(), answers: [{ player_id: 'b', round: 3, value: 'c:3' }] };
    expect(givResolveState(other)).toBeNull();
  });
  it('does nothing once locked; random split totals N and skips the giver and away players', async () => {
    const { givResolveState, givRandomState } = await import('./actions');
    const locked = snap({ ...base(), current: { ...cur, giv: { ...giv, split: { b: 3 } } } });
    expect(givResolveState({ ...locked, answers: [{ player_id: 'a', round: 3, value: 'b:2,c:1' }] })).toBeNull();
    const ps = [...players.slice(0, 3), { id: 'd', name: 'D', away: true }];
    const r = givRandomState(snap({ ...base(), current: cur }, [], ps), () => 0.1).current!.giv!.split!;
    expect(Object.values(r).reduce((x, y) => x + y, 0)).toBe(3);
    expect(Object.keys(r).every((k) => k === 'b' || k === 'c')).toBe(true);
  });
});
