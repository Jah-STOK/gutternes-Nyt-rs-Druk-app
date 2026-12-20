import { describe, expect, it } from 'vitest';
import { activeSlot, initFlipcup, judge, makeTeams, rematchFlipcup, skipActive, slotKey, teamProgress, winnerOf, landedCount } from './flipcup';
import { gameBlockReason, gameLabel, randomKind, startGame } from './framework';
import type { FlipcupRound } from './types';
import type { GameState, Player } from '../types';

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const ans = (player_id: string, value: number, round = 5) => ({ player_id, round, value: String(value) });

describe('makeTeams', () => {
  it.each([4, 5, 6, 7, 20])('splits %i players within 1 and covers everybody', (n) => {
    const { teamA, teamB } = makeTeams(mk(n), Math.random);
    const a = new Set(teamA), b = new Set(teamB);
    expect(Math.abs(a.size - b.size)).toBeLessThanOrEqual(1);
    expect(a.size + b.size).toBe(n);
    for (const id of a) expect(b.has(id)).toBe(false);
    // equal number of required landings
    expect(teamA.length).toBe(teamB.length);
  });
  it('odd: the smaller team\'s first player flips twice (appended again)', () => {
    const { teamA, teamB } = makeTeams(mk(5), () => 0.4);
    const small = teamA.length === 3 && new Set(teamA).size === 2 ? teamA : teamB;
    expect(new Set(small).size).toBe(2);
    expect(small[small.length - 1]).toBe(small[0]);
  });
  it('even: no repeats', () => {
    const { teamA, teamB } = makeTeams(mk(6), Math.random);
    expect(new Set(teamA).size).toBe(3);
    expect(new Set(teamB).size).toBe(3);
  });
});

const g = (over: Partial<FlipcupRound> = {}): FlipcupRound => ({
  kind: 'flipcup', stage: 'play', teamA: ['a', 'b', 'c'], teamB: ['d', 'e', 'd'], skipped: [], round: 5, ...over });

describe('relay', () => {
  it('first slot is active with no answers', () => {
    expect(activeSlot(g(), 'A', [])).toBe(0);
    expect(teamProgress(g(), 'A', [])).toBe(0);
  });
  it('landing moves on to the next teammate', () => {
    const answers = [ans('a', 1)];
    expect(activeSlot(g(), 'A', answers)).toBe(1);
    expect(teamProgress(g(), 'A', answers)).toBe(1);
  });
  it('only leading slots count (later landing without earlier is ignored)', () => {
    expect(teamProgress(g(), 'A', [ans('c', 1)])).toBe(0);
  });
  it('double flipper needs 2 landings', () => {
    let answers = [ans('d', 1), ans('e', 1)];
    expect(teamProgress(g(), 'B', answers)).toBe(2);
    expect(activeSlot(g(), 'B', answers)).toBe(2);
    answers = [ans('d', 2), ans('e', 1)];
    expect(teamProgress(g(), 'B', answers)).toBe(3);
    expect(activeSlot(g(), 'B', answers)).toBe(-1);
  });
  it('ignores answers of other rounds and junk', () => {
    expect(teamProgress(g(), 'A', [ans('a', 1, 4), { player_id: 'a', round: 5, value: 'x' }])).toBe(0);
  });
  it('landedCount parses', () => {
    expect(landedCount([ans('a', 2)], 'a', 5)).toBe(2);
    expect(landedCount([], 'a', 5)).toBe(0);
  });
});

describe('skip', () => {
  it('skips the active slot', () => {
    const n = skipActive(g(), 'A', []);
    expect(n.skipped).toEqual([slotKey('A', 0)]);
    expect(activeSlot(n, 'A', [])).toBe(1);
    expect(activeSlot(n, 'B', [])).toBe(0);
  });
  it('skipped slot of a double flipper does not clear the later one', () => {
    const n = skipActive(g(), 'B', []);
    expect(teamProgress(n, 'B', [ans('e', 1)])).toBe(2);
  });
  it('skipping a double flipper\'s first slot: they only need one landing for the last slot', () => {
    const n = skipActive(g(), 'B', []); // slot 0 (d) skipped
    expect(teamProgress(n, 'B', [ans('e', 1)])).toBe(2);
    expect(teamProgress(n, 'B', [ans('e', 1), ans('d', 1)])).toBe(3);
    expect(winnerOf(n, [ans('e', 1), ans('d', 1)])).toBe('B');
  });
  it('throws when the team is already done', () => {
    expect(() => skipActive(g({ skipped: [0, 1, 2] }), 'A', [])).toThrow();
  });
});

describe('winnerOf', () => {
  it('null while playing', () => expect(winnerOf(g(), [ans('a', 1)])).toBeNull());
  it('first complete team wins', () => {
    expect(winnerOf(g(), [ans('a', 1), ans('b', 1), ans('c', 1)])).toBe('A');
    expect(winnerOf(g(), [ans('d', 2), ans('e', 1)])).toBe('B');
  });
  it('skips can finish a team', () => {
    expect(winnerOf(g({ skipped: [0, 1, 2] }), [])).toBe('A');
  });
  it('both done in the same snapshot: A (deterministic, practically impossible)', () => {
    expect(winnerOf(g(), [ans('a', 1), ans('b', 1), ans('c', 1), ans('d', 2), ans('e', 1)])).toBe('A');
  });
});

describe('judge', () => {
  it('lands inside the zone, hard/soft outside', () => {
    const zone = { centre: 0.6, width: 0.18 };
    expect(judge(0.6, zone)).toBe('land');
    expect(judge(0.51, zone)).toBe('land');
    expect(judge(0.8, zone)).toBe('hard');
    expect(judge(0.3, zone)).toBe('soft');
  });
});

describe('init & framework', () => {
  it('initFlipcup starts in play for the given round', () => {
    const f = initFlipcup(mk(5), () => 0.2, 9);
    expect(f).toMatchObject({ kind: 'flipcup', stage: 'play', skipped: [], round: 9 });
  });
  it('rematch makes new teams and a new round', () => {
    const r = rematchFlipcup(mk(6), Math.random, 12);
    expect(r.round).toBe(12);
    expect(r.winner).toBeUndefined();
  });
  it('framework: min 4, label, startable, random pool', () => {
    expect(gameLabel('flipcup')).toBe('Flip the cup');
    expect(gameBlockReason('flipcup', 3)).toMatch(/4/);
    expect(gameBlockReason('flipcup', 4)).toBeNull();
    const st: GameState = { phase: 'card', round: 3, deck: [], used: [], rules: [] };
    const s = startGame(st, 'flipcup', mk(5));
    expect(s.round).toBe(4);
    expect(s.game).toMatchObject({ kind: 'flipcup', round: 4 });
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(randomKind(4, () => i / 40));
    expect(seen.has('flipcup')).toBe(true);
    const seen3 = new Set<string>();
    for (let i = 0; i < 40; i++) seen3.add(randomKind(3, () => i / 40));
    expect(seen3.has('flipcup')).toBe(false);
  });
});
