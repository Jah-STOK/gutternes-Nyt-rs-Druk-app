import { spicyFilter } from './spicyCards';
import type { ActiveRule, Card, GameState, Player } from './types';
import { MAX_SIPS, canBunder, drinkLevel, rollSpillerSips, sipsLabel } from './sips';
import { rollGivSips } from './giv';

type Rng = () => number;

export const MAX_RULES = 2;
export const RULE_COOLDOWN = 4;
export const RULE_MAX_CARDS = 4;

/** Cards left for a rule, current card included (v1 rules: by round). */
export function ruleCardsLeft(rule: ActiveRule, state: GameState): number {
  return rule.untilCard !== undefined ? rule.untilCard - cardCount(state) + 1 : rule.untilRound - state.round + 1;
}

/** Host removes a rule early. */
export function removeRule(state: GameState, text: string): GameState {
  const i = state.rules.findIndex((r) => r.text === text);
  if (i < 0) return state;
  return { ...state, rules: state.rules.filter((_, j) => j !== i), expiredRules: [...(state.expiredRules ?? []), text] };
}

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
  if (card.type === 'giv') return 2; // the giver plus somebody to give to
  if (card.text.includes('{spiller2}')) return 2;
  if (card.text.includes('{spiller}')) return 1;
  return 0;
}

/** Cadence counter: drawn cards; v1 states without it fall back to round. */
export function cardCount(state: GameState): number {
  return state.cards ?? state.round;
}

/** Heading on card screens. Counts cards, not rounds: a mini-game uses many rounds. */
export function cardLabel(state: GameState): string {
  return `Kort ${cardCount(state)}`;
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

/** Chance per draw to pick one of the room's own cards first, while any are left in the deck. */
export const CUSTOM_CHANCE = 0.2;

export function drawNext(
  state: GameState,
  cards: Card[],
  players: Player[],
  rng: Rng = Math.random,
): GameState {
  cards = spicyFilter(cards, state.settings);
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
  const c = cardCount(state) + 1;
  // Regel cooldown: no regel within 4 cards of the last one, nor while 2 rules are still active.
  const activeAfter = state.rules.filter((r) => (r.untilCard !== undefined ? r.untilCard >= c : r.untilRound >= state.round + 1));
  const skipRegel =
    activeAfter.length >= MAX_RULES || (state.lastRuleCard !== undefined && c - state.lastRuleCard <= RULE_COOLDOWN);

  const select = (okCard: (id: string) => boolean): number => {
    let idx = deck.findIndex(okCard);
    if (idx === -1) {
      // Deck empty (or only unplayable cards left): reshuffle used cards back in.
      const reshuffled = shuffle(used, rng);
      const last = state.current?.card.id;
      if (last && reshuffled.length > 1 && reshuffled[0] === last) {
        reshuffled.push(reshuffled.shift()!);
      }
      deck = [...deck, ...reshuffled];
      used = [];
      idx = deck.findIndex(okCard);
    }
    if (idx === -1) {
      // Still nothing: start over from every card.
      deck = shuffle([...new Set([...cards.map((c2) => c2.id), ...deck])], rng);
      idx = deck.findIndex(okCard);
    }
    return idx;
  };
  // Same type at most twice in a row (only enforced while another playable type exists).
  const recent = state.recentTypes ?? [];
  const lastType = recent[recent.length - 1];
  const blockedType =
    recent.length >= 2 && recent[recent.length - 2] === lastType &&
    cards.some((x) => x.type !== lastType && playable(x.id) && !(skipRegel && x.type === 'regel'))
      ? lastType
      : undefined;
  const notRegel = (id: string) => playable(id) && byId.get(id)!.type !== 'regel';
  const okType = (id: string) => byId.get(id)!.type !== blockedType;
  const strict = skipRegel ? (id: string) => notRegel(id) && okType(id) : (id: string) => playable(id) && okType(id);
  // Prefer a drikhvis statement that was not just played in the mini-game (no side effects if none is left).
  const fresh = (id: string) => {
    const c2 = byId.get(id)!;
    return c2.type !== 'drikhvis' || !(state.drikhvisUsed ?? []).includes(Number(c2.id.split('-')[1]));
  };
  // Own ("Vores kort") cards are few among hundreds of built-ins: give them a fair chance to show up.
  let idx = -1;
  if (deck.some((id) => id.startsWith('c-')) && rng() < CUSTOM_CHANCE) idx = deck.findIndex((id) => id.startsWith('c-') && strict(id));
  if (idx === -1) idx = deck.findIndex((id) => strict(id) && fresh(id));
  if (idx === -1) idx = select(strict);
  // Regel cooldown beats the type rule; never deadlock: a regel is drawn if nothing else can be.
  if (idx === -1 && skipRegel) idx = select(notRegel);
  if (idx === -1) idx = select(playable);
  if (idx === -1) throw new Error('Ingen kort kan spilles med det antal spillere');

  const id = deck[idx];
  const card = byId.get(id)!;
  deck = deck.filter((_, i) => i !== idx);
  used = [...used, id];

  const need = card.type === 'giv' ? 1 : neededPlayers(card);
  const picked = shuffle(players, rng).slice(0, need);
  const targets = picked.map((p) => p.id);
  let text = card.text;
  if (picked[0]) text = text.split('{spiller}').join(picked[0].name);
  if (picked[1]) text = text.split('{spiller2}').join(picked[1].name);

  // Spiller card: who drinks how much is decided here, once, so every phone shows the same.
  let spiller: { playerId: string; sips: number } | undefined;
  let lastBunder = state.lastBunder;
  if (card.type === 'spiller' && players.length) {
    let n = rollSpillerSips(drinkLevel(state.settings), rng);
    const order = shuffle(players, rng);
    let who = order[0];
    if (n >= MAX_SIPS) {
      // The same player never gets a second bunder within BUNDER_GAP cards; else another player, else just under.
      const ok = order.find((p) => canBunder(lastBunder, p.id, c));
      if (ok) {
        who = ok;
        lastBunder = { ...lastBunder, [ok.id]: c };
      } else n = MAX_SIPS - 1;
    }
    spiller = { playerId: who.id, sips: n };
    targets.splice(0, targets.length, who.id);
    text = `${who.name} drikker ${sipsLabel(n)}`;
  }

  // Giv card ("Del ud"): the giver and the amount are fixed here; the split comes later from the giver's phone.
  let giv: { playerId: string; sips: number } | undefined;
  if (card.type === 'giv' && picked[0]) {
    giv = { playerId: picked[0].id, sips: rollGivSips(drinkLevel(state.settings), rng) };
    text = `${picked[0].name} må dele ${giv.sips} tår ud`;
  }

  const round = state.round + 1;
  const alive = (r: ActiveRule) => (r.untilCard !== undefined ? r.untilCard >= c : r.untilRound >= round);
  let rules = state.rules.filter(alive);
  const expiredRules = state.rules.filter((r) => !alive(r)).map((r) => r.text);
  let lastRuleCard = state.lastRuleCard;
  if (card.type === 'regel') {
    rules = [...rules, { text, untilRound: round + RULE_MAX_CARDS, untilCard: c + Math.min(card.rounds ?? RULE_MAX_CARDS, RULE_MAX_CARDS) - 1 }];
    while (rules.length > MAX_RULES) expiredRules.push(rules.shift()!.text);
    lastRuleCard = c;
  }

  return {
    ...state,
    phase: 'card',
    round,
    cards: c,
    deck,
    used,
    current: { card, text, targets, ...(spiller ? { spiller } : {}), ...(giv ? { giv } : {}) },
    rules,
    lastRuleCard,
    lastBunder,
    recentTypes: [...recent, card.type].slice(-2),
    expiredRules,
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
