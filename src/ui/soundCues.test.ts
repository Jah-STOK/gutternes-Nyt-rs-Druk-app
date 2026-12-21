import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';
import { detectCues } from './soundCues';
import { musicWanted, nextMusicPref } from './musicPref';

const ME = 'p1';
const base: GameState = { phase: 'lobby', round: 0, deck: [], used: [], rules: [] };
const snap = (state: Partial<GameState>, players = ['p0', 'p1'], extra: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  room: { host_id: 'p0', state: { ...base, ...state } },
  players: players.map((id) => ({ id, name: id })),
  votes: [], answers: [], ...extra,
});
const cardState = (id: string, extra: Partial<NonNullable<GameState['current']>> = {}, round = 1): Partial<GameState> => ({
  phase: 'card', round, current: { card: { id, type: 'udfordring', text: 'x' }, text: 'x', targets: [], ...extra },
});
const names = (a: RoomSnapshot | null, b: RoomSnapshot) => detectCues(a, b, ME).map((c) => c.cue);

describe('detectCues', () => {
  it('is silent on the first snapshot and on identical snapshots', () => {
    const s = snap(cardState('a'));
    expect(names(null, s)).toEqual([]);
    expect(names(s, snap(cardState('a')))).toEqual([]);
  });

  it('new card -> newCard; a card naming me adds myTurn', () => {
    const a = snap({ phase: 'lobby' });
    expect(names(a, snap(cardState('a')))).toEqual(['newCard']);
    expect(names(a, snap(cardState('a', { spiller: { playerId: ME, sips: 3 } })))).toEqual(['newCard', 'myTurn']);
    expect(names(a, snap(cardState('a', { giv: { playerId: ME, sips: 3 } })))).toEqual(['newCard', 'myTurn']);
    expect(names(a, snap(cardState('a', { spiller: { playerId: 'p0', sips: 3 } })))).toEqual(['newCard']);
  });

  it('the same card on a later round (re-render/poll) does not fire again', () => {
    expect(names(snap(cardState('a', {}, 1)), snap(cardState('a', {}, 2)))).toEqual([]);
  });

  it('vote result -> reveal, plus fail when I drink', () => {
    const a = snap(cardState('a'));
    expect(names(a, snap({ phase: 'result', round: 2, result: { loserIds: ['p0'] } }))).toEqual(['reveal']);
    expect(names(a, snap({ phase: 'result', round: 2, result: { loserIds: [ME] } }))).toEqual(['reveal', 'fail']);
  });

  it('join fires in the lobby for others only', () => {
    const a = snap({}, ['p0', 'p1']);
    expect(names(a, snap({}, ['p0', 'p1', 'p2']))).toEqual(['join']);
    expect(names(snap({}, ['p0']), snap({}, ['p0', ME]))).toEqual([]);
    expect(names(a, snap({}, ['p0']))).toEqual([]);
  });

  it('my Klar tap -> ready (once)', () => {
    const a = snap(cardState('a'));
    const b = snap(cardState('a'), ['p0', 'p1'], { ready: [{ player_id: ME, round: 1 }] });
    expect(names(a, b)).toEqual(['ready']);
    expect(names(b, b)).toEqual([]);
    expect(names(a, snap(cardState('a'), ['p0', 'p1'], { ready: [{ player_id: 'p0', round: 1 }] }))).toEqual([]);
  });

  it('games: start, my turn, quiz reveal, flipcup win/fail, rodsort', () => {
    const card = snap(cardState('a'));
    const sandhed = snap({ phase: 'game', round: 3, game: { kind: 'sandhed', playerId: ME } });
    expect(names(card, sandhed)).toEqual(['newCard', 'myTurn']);
    const quiz = (reveal: boolean): RoomSnapshot => snap({ phase: 'game', game: { kind: 'quiz', qIndex: 0, questionIds: [1], rounds: [1], reveal } });
    expect(names(quiz(false), quiz(true))).toEqual(['reveal']);
    const fc = (stage: 'play' | 'done', winner?: 'A' | 'B'): RoomSnapshot =>
      snap({ phase: 'game', game: { kind: 'flipcup', stage, teamA: [ME], teamB: ['p0'], winner, skipped: [], round: 1 } });
    expect(names(fc('play'), fc('done', 'A'))).toEqual(['win']);
    expect(names(fc('play'), fc('done', 'B'))).toEqual(['fail']);
    const rs = (correct?: boolean): RoomSnapshot => snap({ phase: 'game', game: { kind: 'rodsort', playerId: ME, deck: [], stage: 'farve', correct } });
    expect(names(rs(), rs(true))).toEqual(['win']);
    expect(names(rs(), rs(false))).toEqual(['fail']);
  });

  it('imposter start never plays the personal chime', () => {
    const imp = snap({ phase: 'imposter', imposter: { category: 'c', word: 'w', imposterIds: [ME], revealed: false } });
    expect(names(snap(cardState('a')), imp)).toEqual(['newCard']);
  });

  it('nothing once ended', () => {
    expect(names(snap(cardState('a')), snap({ phase: 'ended' }))).toEqual([]);
  });
});

describe('music preference', () => {
  it('auto = host only; on/off are absolute', () => {
    expect(musicWanted('auto', true)).toBe(true);
    expect(musicWanted('auto', false)).toBe(false);
    expect(musicWanted('on', false)).toBe(true);
    expect(musicWanted('off', true)).toBe(false);
  });
  it('cycles auto -> on -> off -> auto', () => {
    expect(nextMusicPref('auto')).toBe('on');
    expect(nextMusicPref('on')).toBe('off');
    expect(nextMusicPref('off')).toBe('auto');
  });
  it('defaults to auto and persists in gn_music', async () => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
    const p = await import('./musicPref');
    expect(p.getMusicPref()).toBe('auto');
    p.setMusicPref('off');
    expect(m.get('gn_music')).toBe('off');
    expect(p.getMusicPref()).toBe('off');
    m.set('gn_music', 'junk');
    expect(p.getMusicPref()).toBe('auto');
    vi.unstubAllGlobals();
  });
});

describe('without AudioContext', () => {
  beforeEach(() => { vi.resetModules(); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it('every sound entry point is a silent no-op', async () => {
    const s = await import('./sfx');
    const m = await import('./music');
    expect(() => {
      for (const c of ['newCard', 'myTurn', 'tick', 'reveal', 'win', 'fail', 'ready', 'join', 'ended', 'firework', 'beep', 'beepLast'] as const) s.playCue(c, 0.1);
      s.countdownBeep(3); s.fireworkBurst(); s.unlockSfx();
      m.musicGesture(); m.syncMusic({ phase: 'lobby', host: true }); m.refreshMusic(); m.syncMusic(null);
    }).not.toThrow();
    expect(m.musicPlaying()).toBe(false);
  });
});
