import { describe, expect, it } from 'vitest';
import { COOLDOWN, decideAuto, enabledGames, levelOf, GAME_CHANCE, IMPOSTER_CHANCE } from './autoplay';
import { IMPLEMENTED } from './games/framework';
import type { GameState } from './types';

const st = (over: Partial<GameState> = {}): GameState => ({ phase: 'card', round: 10, cards: 10, deck: [], used: [], rules: [], ...over });
/** Deterministic LCG. */
const seeded = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('decideAuto', () => {
  it('imposter roll comes first and wins', () => {
    expect(decideAuto(st(), 5, seq(0.0, 0.0, 0))).toEqual({ type: 'imposter' });
  });
  it('then game roll, then pick', () => {
    const r = decideAuto(st(), 5, seq(0.9, 0.05, 0));
    expect(r).toEqual({ type: 'game', kind: IMPLEMENTED[0] });
  });
  it('nothing when both rolls miss', () => {
    expect(decideAuto(st(), 5, seq(0.9, 0.9))).toBeNull();
  });
  it('Fra = never', () => {
    const s = st({ settings: { autoChance: 0, imposterChance: 0 } });
    const r = seeded(1);
    for (let i = 0; i < 2000; i++) expect(decideAuto(s, 8, r)).toBeNull();
  });
  it('respects probabilities (game normal ≈ 14%, imposter ≈ 8%)', () => {
    const r = seeded(7);
    let g = 0, im = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const d = decideAuto(st(), 8, r);
      if (d?.type === 'game') g++;
      if (d?.type === 'imposter') im++;
    }
    expect(im / N).toBeGreaterThan(0.06);
    expect(im / N).toBeLessThan(0.1);
    // game roll only happens after an imposter miss: 0.92 * 0.14 ≈ 12.9%
    expect(g / N).toBeGreaterThan(0.11);
    expect(g / N).toBeLessThan(0.15);
  });
  it('cooldown: ≥3 normal cards between auto events', () => {
    const always = () => 0;
    expect(decideAuto(st({ cards: 10, lastAutoCard: 10 }), 5, always)).toBeNull(); // c=11
    expect(decideAuto(st({ cards: 12, lastAutoCard: 10 }), 5, always)).toBeNull(); // c=13 → 2 normal cards
    expect(decideAuto(st({ cards: 10, lastAutoCard: 11 - 1 - COOLDOWN + 0 }), 5, always)).not.toBeNull();
    expect(decideAuto(st({ cards: 13, lastAutoCard: 10 }), 5, always)).not.toBeNull(); // c=14 → 3 normal cards between
  });
  it('disabled games are never chosen', () => {
    const s = st({ settings: { autoGames: ['quiz', 'flipcup'], autoChance: 1, imposterChance: 0 } });
    const r = seeded(3);
    for (let i = 0; i < 300; i++) {
      const d = decideAuto(s, 8, r);
      expect(d?.type).toBe('game');
      expect(['quiz', 'flipcup']).toContain((d as { kind: string }).kind);
    }
  });
  it('none enabled / none playable → no auto game', () => {
    expect(decideAuto(st({ settings: { autoGames: [], autoChance: 1, imposterChance: 0 } }), 8, () => 0)).toBeNull();
    expect(decideAuto(st({ settings: { autoGames: ['flipcup'], autoChance: 1, imposterChance: 0 } }), 3, () => 0)).toBeNull();
  });
  it('min-player filtering: forsaet needs 3, flipcup 4', () => {
    const s = st({ settings: { autoChance: 1, imposterChance: 0 } });
    const r = seeded(5);
    for (let i = 0; i < 300; i++) {
      const d = decideAuto(s, 2, r) as { kind: string };
      expect(['forsaet', 'tosandheder', 'flipcup']).not.toContain(d.kind);
    }
  });
  it('never the same game twice in a row when >1 option', () => {
    const s = st({ lastAutoGame: 'quiz', settings: { autoGames: ['quiz', 'kongen'], autoChance: 1, imposterChance: 0 } });
    const r = seeded(9);
    for (let i = 0; i < 100; i++) expect(decideAuto(s, 4, r)).toEqual({ type: 'game', kind: 'kongen' });
    const one = st({ lastAutoGame: 'quiz', settings: { autoGames: ['quiz'], autoChance: 1, imposterChance: 0 } });
    expect(decideAuto(one, 4, () => 0)).toEqual({ type: 'game', kind: 'quiz' });
  });
  it('imposter needs ≥3 players', () => {
    expect(decideAuto(st({ settings: { autoChance: 0 } }), 2, () => 0)).toBeNull();
  });
  it('old state without settings = defaults', () => {
    expect(enabledGames(undefined)).toEqual(IMPLEMENTED);
    expect(levelOf(0.14, GAME_CHANCE)).toBe('normal');
    expect(levelOf(0.25, GAME_CHANCE)).toBe('ofte');
    expect(levelOf(0.05, IMPOSTER_CHANCE)).toBe('sjaeldent');
  });
});
