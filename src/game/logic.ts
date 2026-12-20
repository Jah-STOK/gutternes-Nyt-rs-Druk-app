import type { Card, GameState, Player } from './types';

type Rng = () => number;

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** How many distinct players a card text needs (0, 1 or 2). */
function neededPlayers(card: Card): number {
  if (card.text.includes('{spiller2}')) return 2;
  if (card.text.includes('{spiller}')) return 1;
  return 0;
}

/** Cadence counter: drawn cards; v1 states without it fall back to round. */
export function cardCount(state: GameState): number {
  return state.cards ?? state.round;
}

export function newGame(cards: Card[], rng: Rng = Math.random): GameState {
  return {
    phase: 'lobby',
    round: 0,
    deck: shuffle(
      cards.map((c) => c.id),
      rng,
    ),
    used: [],
    rules: [],
  };
}

export function drawNext(
  state: GameState,
  cards: Card[],
  players: Player[],
  rng: Rng = Math.random,
): GameState {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const playable = (id: string): boolean => {
    const c = byId.get(id);
    return !!c && neededPlayers(c) <= players.length;
  };

  // Ids unknown to this phone's card list (e.g. custom cards after a host handover) stay in
  // deck/used but are never chosen. Cards added since the deck was built enter at random spots.
  let deck = [...state.deck];
  let used = [...state.used];
  const known = new Set([...deck, ...used]);
  for (const c of cards) {
    if (known.has(c.id)) continue;
    known.add(c.id);
    deck.splice(Math.floor(rng() * (deck.length + 1)), 0, c.id);
  }
  let idx = deck.findIndex(playable);

  if (idx === -1) {
    // Deck empty (or only unplayable cards left): reshuffle used cards back in.
    const reshuffled = shuffle(used, rng);
    const last = state.current?.card.id;
    if (last && reshuffled.length > 1 && reshuffled[0] === last) {
      reshuffled.push(reshuffled.shift()!);
    }
    deck = [...deck, ...reshuffled];
    used = [];
    idx = deck.findIndex(playable);
  }
  if (idx === -1) {
    // Still nothing: start over from every card.
    deck = shuffle([...new Set([...cards.map((c) => c.id), ...deck])], rng);
    idx = deck.findIndex(playable);
  }
  if (idx === -1) throw new Error('Ingen kort kan spilles med det antal spillere');

  const id = deck[idx];
  const card = byId.get(id)!;
  deck = deck.filter((_, i) => i !== idx);
  used = [...used, id];

  const need = neededPlayers(card);
  const picked = shuffle(players, rng).slice(0, need);
  const targets = picked.map((p) => p.id);
  let text = card.text;
  if (picked[0]) text = text.split('{spiller}').join(picked[0].name);
  if (picked[1]) text = text.split('{spiller2}').join(picked[1].name);

  const round = state.round + 1;
  const rules = state.rules.filter((r) => r.untilRound >= round);
  if (card.type === 'regel') {
    rules.push({ text, untilRound: round + (card.rounds ?? 5) });
  }

  return {
    ...state,
    phase: 'card',
    round,
    cards: cardCount(state) + 1,
    deck,
    used,
    current: { card, text, targets },
    rules,
    result: undefined,
    imposter: undefined,
    game: undefined,
  };
}

export function tally(votes: { target_id: string }[]): string[] {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v.target_id, (counts.get(v.target_id) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  if (max === 0) return [];
  return [...counts].filter(([, n]) => n === max).map(([id]) => id);
}
