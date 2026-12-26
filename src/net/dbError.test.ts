import { describe, expect, it } from 'vitest';
import { dbMessage } from './dbError';

describe('dbMessage', () => {
  it('hides technical database errors', () => {
    expect(dbMessage({ message: 'new row for relation "players" violates check constraint "players_name_len"' })).toBe('Noget gik galt, prøv igen');
    expect(dbMessage({})).toBe('Noget gik galt, prøv igen');
  });
  it('keeps our own Danish messages and network errors', () => {
    for (const m of ['Rummet er fuldt (højst 20)', 'For mange forsøg – vent 10 minutter', 'TypeError: Failed to fetch']) expect(dbMessage({ message: m })).toBe(m);
  });
});
