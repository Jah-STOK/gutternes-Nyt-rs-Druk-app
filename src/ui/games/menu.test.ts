import { describe, expect, it, vi } from 'vitest';
import { menuStaysOpen } from './menu';

vi.mock('../confetti', () => ({ stopConfetti: () => undefined }));

describe('the game menu while the screen behind it changes', () => {
  it('stays open when a card turns into its result or the next card, and closes for everything else', () => {
    expect(menuStaysOpen('card', 'result')).toBe(true);
    expect(menuStaysOpen('result', 'card')).toBe(true);
    expect(menuStaysOpen('card', 'card')).toBe(true);
    expect(menuStaysOpen('card', 'game')).toBe(false);
    expect(menuStaysOpen('result', 'imposter')).toBe(false);
    expect(menuStaysOpen('card', 'ended')).toBe(false);
  });
});
