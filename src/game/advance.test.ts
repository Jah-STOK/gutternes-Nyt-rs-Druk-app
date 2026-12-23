import { describe, expect, it } from 'vitest';
import type { GameState, Player } from './types';
import { FORCE_AFTER_MS, forceNeedsConfirm, readyProgress, readyStep, revealStep } from './advance';
import { QUIZ } from './games/quizQuestions';

const P = (id: string, away = false): Player => (away ? { id, name: id, away: true } : { id, name: id });
const players = ['a', 'b', 'c', 'd'].map((id) => P(id));
const st = (o: Partial<GameState>): GameState => ({ phase: 'card', round: 5, deck: [], used: [], rules: [], ...o });
const card = (type: string) => ({ card: { id: 'x', type: type as never, text: 't' }, text: 't', targets: [] });

describe('readyProgress', () => {
  it('counts only eligible players of this round', () => {
    const ps = [P('a'), P('b'), P('c', true)];
    const r = readyProgress(ps, [{ player_id: 'a', round: 5 }, { player_id: 'b', round: 4 }, { player_id: 'c', round: 5 }], 5);
    expect(r).toMatchObject({ ready: 1, total: 2, all: false, text: 'Klar: 1/2' });
    expect(r.missing.map((p) => p.id)).toEqual(['b']);
  });
  it('all when every eligible is ready, away players never block', () => {
    const ps = [P('a'), P('b'), P('c', true)];
    expect(readyProgress(ps, [{ player_id: 'a', round: 5 }, { player_id: 'b', round: 5 }], 5).all).toBe(true);
  });
  it('a new round starts empty (ready is per round)', () => {
    expect(readyProgress(players, players.map((p) => ({ player_id: p.id, round: 5 })), 6)).toMatchObject({ ready: 0, all: false });
  });
  it('everybody away counts everybody; nobody → never all', () => {
    expect(readyProgress([P('a', true)], [{ player_id: 'a', round: 1 }], 1).all).toBe(true);
    expect(readyProgress([], [], 1).all).toBe(false);
  });
  it('ignores ready rows of players that left', () => {
    expect(readyProgress([P('a')], [{ player_id: 'gone', round: 5 }], 5).ready).toBe(0);
  });
});

describe('readyStep', () => {
  it('plain cards advance with next; vote cards only on the result; hvemvar only on the reveal', () => {
    expect(readyStep(st({ current: card('udfordring') }), players)).toBe('next');
    expect(readyStep(st({ current: card('spiller') }), players)).toBe('next');
    expect(readyStep(st({ current: card('mest') }), players)).toBeNull();
    expect(readyStep(st({ current: card('hvemvar') }), players)).toBeNull();
    expect(readyStep(st({ phase: 'result', current: card('mest'), result: { loserIds: [] } }), players)).toBe('next');
    expect(readyStep(st({ phase: 'result', current: card('hvemvar'), result: { loserIds: [] } }), players)).toBe('next');
  });
  it('lobby, ended and midnight have no ready step', () => {
    expect(readyStep(st({ phase: 'lobby' }), players)).toBeNull();
    expect(readyStep(st({ phase: 'ended' }), players)).toBeNull();
    expect(readyStep(st({ phase: 'card' }), players)).toBeNull();
  });
  it('imposter: words → vote, result → next, voting → none', () => {
    const im = { category: 'c', word: 'w', imposterIds: ['a'], revealed: false };
    expect(readyStep(st({ phase: 'imposter', imposter: im }), players)).toBe('imposterVote');
    expect(readyStep(st({ phase: 'imposter', imposter: { ...im, voting: true } }), players)).toBeNull();
    expect(readyStep(st({ phase: 'result', imposter: { ...im, revealed: true } }), players)).toBe('next');
  });
  it('mini-games', () => {
    const g = (game: GameState['game']) => st({ phase: 'game', game });
    expect(readyStep(g({ kind: 'sandhed', playerId: 'a', choice: 'sandhed', text: 'x' }), players)).toBe('back');
    expect(readyStep(g({ kind: 'sandhed', playerId: 'a' }), players)).toBeNull();
    expect(readyStep(g({ kind: 'vandfald', starterId: 'a', direction: 'med' }), players)).toBe('back');
    const quiz = { kind: 'quiz' as const, qIndex: 0, questionIds: [1, 2], rounds: [5], reveal: true };
    expect(readyStep(g(quiz), players)).toBe('quizNext');
    expect(readyStep(g({ ...quiz, reveal: false }), players)).toBeNull();
    expect(readyStep(g({ ...quiz, qIndex: 2 }), players)).toBe('back');
    const fs = { kind: 'forsaet' as const, stage: 'svar' as const, order: ['a', 'b'], index: 0, writeRound: 4 };
    expect(readyStep(g(fs), players)).toBe('forsaetNext');
    expect(readyStep(g({ ...fs, index: 1 }), players)).toBe('back');
    const ts = { kind: 'tosandheder' as const, order: ['a', 'b'], idx: 0, stage: 'reveal' as const, rounds: [5], lie: 1, guesses: {} };
    expect(readyStep(g(ts), players)).toBe('tosNext');
    expect(readyStep(g({ ...ts, idx: 1 }), players)).toBe('back');
    expect(readyStep(g({ kind: 'flipcup', stage: 'play', teamA: [], teamB: [], skipped: [], round: 5 }), players)).toBeNull();
    expect(readyStep(g({ kind: 'drikhvis', stage: 'play', ids: [1], idx: 0, startedAt: 0 }), players)).toBeNull();
  });
});

describe('revealStep (auto reveal when every eligible player has answered)', () => {
  const ans = (ids: string[], value: string, round = 5) => ids.map((player_id) => ({ player_id, round, value }));
  const vts = (ids: string[], round = 5) => ids.map((voter_id) => ({ voter_id, target_id: 'a', round }));
  const input = (state: GameState, answers = ans([], ''), votes = vts([]), ps = players) => ({ state, players: ps, answers, votes });

  it('hvemvar: all eligible typed something', () => {
    const s = st({ current: card('hvemvar') });
    expect(revealStep(input(s, ans(['a', 'b', 'c'], 'x')))).toBeNull();
    expect(revealStep(input(s, ans(['a', 'b', 'c', 'd'], 'x')))).toBe('hvemvarReveal');
    expect(revealStep(input(s, ans(['a', 'b', 'd'], 'x'), [], [P('a'), P('b'), P('c', true), P('d')]))).toBe('hvemvarReveal');
    expect(revealStep(input(s, ans(['a', 'b', 'c', 'd'], 'x', 4)))).toBeNull();
    expect(revealStep(input({ ...s, phase: 'result' }, ans(['a', 'b', 'c', 'd'], 'x')))).toBeNull();
  });
  it('quiz: all eligible picked an option', () => {
    const s = st({ phase: 'game', game: { kind: 'quiz', qIndex: 0, questionIds: [0, 1], rounds: [5], reveal: false } });
    expect(QUIZ[0]).toBeDefined();
    expect(revealStep(input(s, ans(['a', 'b', 'c'], '1')))).toBeNull();
    expect(revealStep(input(s, ans(['a', 'b', 'c', 'd'], '1')))).toBe('quizReveal');
    expect(revealStep(input(s, ans(['a', 'b', 'c', 'd'], 'junk')))).toBeNull();
    const done = st({ phase: 'game', game: { kind: 'quiz', qIndex: 0, questionIds: [0, 1], rounds: [5], reveal: true } });
    expect(revealStep(input(done, ans(['a', 'b', 'c', 'd'], '1')))).toBeNull();
  });
  it('tosandheder: teller locked + every other eligible guessed', () => {
    const g = { kind: 'tosandheder' as const, order: ['a', 'b', 'c', 'd'], idx: 0, stage: 'tell' as const, rounds: [5] };
    const s = st({ phase: 'game', round: 5, game: g });
    expect(revealStep(input(s, ans(['b', 'c', 'd'], '2')))).toBeNull(); // teller not locked
    expect(revealStep(input(s, ans(['a', 'b', 'c'], '2')))).toBeNull(); // d missing
    expect(revealStep(input(s, ans(['a', 'b', 'c', 'd'], '2')))).toBe('tosReveal');
    expect(revealStep(input(s, ans(['a', 'b', 'c'], '2'), [], [P('a'), P('b'), P('c'), P('d', true)]))).toBe('tosReveal');
  });
  it('forsaet: skriv needs everybody and ≥3 writers; gaet needs everybody voted', () => {
    const skriv = st({ phase: 'game', game: { kind: 'forsaet', stage: 'skriv', order: [], index: 0 } });
    expect(revealStep(input(skriv, ans(['a', 'b', 'c'], 'forsæt')))).toBeNull();
    expect(revealStep(input(skriv, ans(['a', 'b', 'c', 'd'], 'forsæt')))).toBe('forsaetGaet');
    expect(revealStep(input(skriv, ans(['a', 'b'], 'forsæt'), [], [P('a'), P('b')]))).toBeNull(); // <3 writers
    expect(revealStep(input(skriv, ans(['a', 'b', 'c', 'd'], '   ')))).toBeNull();
    const gaet = st({ phase: 'game', game: { kind: 'forsaet', stage: 'gaet', order: ['a'], index: 0, writeRound: 4 } });
    expect(revealStep(input(gaet, [], vts(['a', 'b', 'c'])))).toBeNull();
    expect(revealStep(input(gaet, [], vts(['a', 'b', 'c', 'd'])))).toBe('forsaetReveal');
    expect(revealStep(input(gaet, [], vts(['a', 'b', 'c', 'd'], 4)))).toBeNull();
  });
  it('nothing for other screens', () => {
    expect(revealStep(input(st({ current: card('udfordring') })))).toBeNull();
    expect(revealStep(input(st({ phase: 'lobby' })))).toBeNull();
  });
});

describe('forceNeedsConfirm', () => {
  it('fallback button asks for confirmation during the first 15 s', () => {
    expect(forceNeedsConfirm(1000, 1000 + FORCE_AFTER_MS - 1)).toBe(true);
    expect(forceNeedsConfirm(1000, 1000 + FORCE_AFTER_MS)).toBe(false);
  });
});

describe('giv card (Del ud)', () => {
  const giv = { card: { id: 'giv-1', type: 'giv' as const, text: 't' }, text: 't', targets: ['a'], giv: { playerId: 'a', sips: 3 } };
  it('no Klar until the split is locked, then next', () => {
    expect(readyStep(st({ current: giv }), players)).toBeNull();
    expect(readyStep(st({ current: { ...giv, giv: { ...giv.giv, split: { b: 3 } } } }), players)).toBe('next');
  });
});

describe('last screens of the mini-games', () => {
  const at = (game: unknown) => readyStep(st({ phase: 'game', game } as never), players);
  it('lead back to the cards when everybody tapped Videre', () => {
    expect(at({ kind: 'kongen', deck: ['SA'], kings: 4 })).toBe('back');
    expect(at({ kind: 'flipcup', stage: 'done' })).toBe('back');
    expect(at({ kind: 'drikhvis', stage: 'done' })).toBe('back');
    expect(at({ kind: 'forsaet', stage: 'svar', index: 1, order: ['a', 'b'] })).toBe('back');
  });
  it('never fire while the game is still running', () => {
    expect(at({ kind: 'kongen', deck: ['SA'], kings: 3 })).toBeNull();
    expect(at({ kind: 'flipcup', stage: 'play' })).toBeNull();
    expect(at({ kind: 'drikhvis', stage: 'play' })).toBeNull();
    expect(at({ kind: 'forsaet', stage: 'svar', index: 0, order: ['a', 'b'] })).toBe('forsaetNext');
    expect(at({ kind: 'rodsort', stage: 'farve' })).toBeNull();
  });
  it('rodsort: "Videre" only when the last player has guessed', () => {
    const ps = [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }];
    const at = (game: object, players: object[] = ps) =>
      readyStep({ phase: 'game', round: 3, game: { kind: 'rodsort', deck: [], stage: 'hojlav', ...game } } as never, players as never);
    const guessed = { guess: 'rod', current: 'H2', correct: true };
    expect(at({ playerId: 'a', ...guessed })).toBeNull();
    expect(at({ playerId: 'b', played: ['a'] })).toBeNull();
    expect(at({ playerId: 'b', played: ['a'], ...guessed })).toBe('back');
    // somebody who is away is not waited for
    expect(at({ playerId: 'a', ...guessed }, [ps[0], { ...ps[1], away: true }])).toBe('back');
  });
});
