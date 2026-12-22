import { describe, expect, it } from 'vitest';
import { SEAT, seatKey } from './seat';

describe('seatKey', () => {
  it('leaves keys unchanged outside the test table', () => {
    expect(SEAT).toBe('');
    expect(seatKey('gn_player_id')).toBe('gn_player_id');
  });
});
