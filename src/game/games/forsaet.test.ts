import { describe, expect, it } from 'vitest';
import { forsaetOutcome, forsaetWriters, initForsaet, startGaet } from './forsaet';

const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));

describe('forsaetOutcome', () => {
  it('right guessers make the author drink', () => {
    const o = forsaetOutcome('a', [{ voter_id: 'b', target_id: 'a' }, { voter_id: 'c', target_id: 'd' }, { voter_id: 'd', target_id: 'a' }]);
    expect(o).toEqual({ authorDrinks: 2, wrongIds: [] });
  });
  it('nobody right: wrong guessers drink', () => {
    const o = forsaetOutcome('a', [{ voter_id: 'b', target_id: 'c' }, { voter_id: 'c', target_id: 'd' }]);
    expect(o).toEqual({ authorDrinks: 0, wrongIds: ['b', 'c'] });
  });
});

describe('forsaet flow', () => {
  it('needs 3 writers', () => {
    expect(() => startGaet(initForsaet(), 5, ['a', 'b'])).toThrow();
    const g = startGaet(initForsaet(), 5, ['a', 'b', 'c'], () => 0.3);
    expect(g.stage).toBe('gaet');
    expect(g.writeRound).toBe(5);
    expect([...g.order].sort()).toEqual(['a', 'b', 'c']);
  });
  it('caps at 12', () => {
    const ids = Array.from({ length: 15 }, (_, i) => `p${i}`);
    expect(startGaet(initForsaet(), 5, ids).order).toHaveLength(12);
  });
  it('late joiner can answer; blanks and absent players ignored', () => {
    const answers = [
      { player_id: 'a', round: 5, value: 'Løbe mere' },
      { player_id: 'd', round: 5, value: '  ' },
      { player_id: 'c', round: 5, value: 'x' },
      { player_id: 'zz', round: 5, value: 'gone' },
      { player_id: 'b', round: 4, value: 'old' },
    ];
    expect(forsaetWriters(answers, 5, players)).toEqual(['a', 'c']);
    expect(forsaetWriters(answers, 5, [...players, { id: 'zz', name: 'Z' }])).toContain('zz');
  });
});
