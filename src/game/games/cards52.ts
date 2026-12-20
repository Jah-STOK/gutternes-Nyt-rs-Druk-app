type Rng = () => number;

export type Suit = 'S' | 'H' | 'D' | 'C';
export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

/** Shuffled 52-card deck; codes are suit letter + rank ('H10', 'SA', 'DK'). */
export function newDeck(rng: Rng = Math.random): string[] {
  const deck = SUITS.flatMap((s) => RANKS.map((r) => s + r));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function suitOf(code: string): Suit {
  return code[0] as Suit;
}

export function rankOf(code: string): string {
  return code.slice(1);
}

/** Ace high: 2..10, J=11, Q=12, K=13, A=14. */
export function rankValue(code: string): number {
  const r = rankOf(code);
  if (r === 'A') return 14;
  if (r === 'K') return 13;
  if (r === 'Q') return 12;
  if (r === 'J') return 11;
  return Number(r);
}

export function isRed(code: string): boolean {
  const s = suitOf(code);
  return s === 'H' || s === 'D';
}
