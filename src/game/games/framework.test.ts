import { describe, expect, it } from 'vitest';
import type { GameState, Player } from '../types';
import { drawNext, newGame } from '../logic';
import { startImposter } from '../imposter';
import { gameBlockReason, IMPLEMENTED, minPlayers, randomKind, shouldAutoGame, startGame } from './framework';
import { KONSEKVENS, SANDHED } from './content';
import { resolveSandhed } from './sandhed';

const players: Player[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const base = (): GameState => ({ ...newGame([{ id: 'c1', type: 'udfordring', text: 'x' }]), phase: 'card', round: 3 });

describe('startGame', () => {
  it('vandfald picks starter among players', () => {
    const s = startGame(base(), 'vandfald', players, () => 0.6);
    expect(s.phase).toBe('game');
    expect(s.round).toBe(4);
    expect(s.game?.kind).toBe('vandfald');
    if (s.game?.kind !== 'vandfald') throw new Error();
    expect(players.map((p) => p.id)).toContain(s.game.starterId);
    expect(['med', 'mod']).toContain(s.game.direction);
  });
  it('throws for kinds not implemented yet', () => {
    expect(() => startGame(base(), 'foo' as never, players)).toThrow('Ikke klar endnu');
  });
  it('minPlayers gates forsaet', () => {
    expect(minPlayers('forsaet')).toBe(3);
    expect(minPlayers('vandfald')).toBe(2);
    expect(gameBlockReason('forsaet', 2)).not.toBeNull();
  });
  it('throws below minimum', () => {
    expect(() => startGame(base(), 'sandhed', players.slice(0, 1))).toThrow(/mindst 2/);
  });
  it('drawNext and startImposter clear game', () => {
    const g = startGame(base(), 'sandhed', players);
    expect(drawNext(g, [{ id: 'c1', type: 'udfordring', text: 'x' }, { id: 'c2', type: 'udfordring', text: 'y' }], players).game).toBeUndefined();
    expect(startImposter(g, players).game).toBeUndefined();
  });
});

describe('forsaet/quiz start', () => {
  it('both implemented; forsaet needs 3 players', () => {
    expect(gameBlockReason('quiz', 2)).toBeNull();
    expect(gameBlockReason('forsaet', 2)).toMatch(/mindst 3/);
    expect(() => startGame(base(), 'forsaet', players.slice(0, 2))).toThrow(/mindst 3/);
    const q = startGame(base(), 'quiz', players);
    if (q.game?.kind !== 'quiz') throw new Error();
    expect(q.game.rounds).toEqual([q.round]);
    expect(startGame(base(), 'forsaet', players).game?.kind).toBe('forsaet');
  });
  it('auto-games never pick forsaet below 3 players', () => {
    for (let i = 0; i < 50; i++) expect(randomKind(2)).not.toBe('forsaet');
  });
});

describe('shouldAutoGame', () => {
  it('every 7th, not imposter rounds', () => {
    expect(shouldAutoGame(7, 3)).toBe(true);
    expect(shouldAutoGame(14, 3)).toBe(true);
    expect(shouldAutoGame(70, 3)).toBe(false);
    expect(shouldAutoGame(10, 3)).toBe(false);
    expect(shouldAutoGame(7, 1)).toBe(false);
  });
  it('picks only implemented kinds', () => {
    for (let i = 0; i < 20; i++) expect(IMPLEMENTED).toContain(randomKind(4, Math.random));
  });
});

describe('sandhed', () => {
  it('content sizes', () => {
    expect(SANDHED.length).toBeGreaterThanOrEqual(30);
    expect(KONSEKVENS.length).toBeGreaterThanOrEqual(30);
  });
  it('resolve picks text from right list and fills {spiller}', () => {
    const r = { kind: 'sandhed' as const, playerId: 'a' };
    const s = resolveSandhed(r, 'sandhed', players, () => 0);
    expect(s.choice).toBe('sandhed');
    expect(SANDHED).toContain(s.text);
    for (let i = 0; i < KONSEKVENS.length; i++) {
      const k = resolveSandhed(r, 'konsekvens', players, () => i / KONSEKVENS.length);
      expect(k.text).not.toContain('{spiller}');
      expect(k.text).not.toMatch(/\bA\b/); // never the chosen player
    }
    expect(KONSEKVENS).toContain(KONSEKVENS.find((t) => !t.includes('{spiller}')));
  });
});
