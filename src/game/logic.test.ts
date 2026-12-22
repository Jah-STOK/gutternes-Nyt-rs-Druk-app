import { describe, expect, it } from 'vitest';
import { cardLabel, drawNext, newGame, removeRule, ruleCardsLeft, tally } from './logic';
import { DEFAULT_CARDS } from './cards';
import type { Card, GameState, Player } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const players: Player[] = [
  { id: 'p1', name: 'Anders' },
  { id: 'p2', name: 'Bo' },
  { id: 'p3', name: 'Carsten' },
];

const cards: Card[] = [
  { id: 'a', type: 'mest', text: 'Hvem er mest tilbøjelig til at sove til 12-slag?' },
  { id: 'b', type: 'udfordring', text: '{spiller} og {spiller2} skåler. {spiller} drikker først.' },
  { id: 'c', type: 'aldrig', text: 'Jeg har aldrig kysset nogen kl. 00.' },
];

describe('newGame', () => {
  it('shuffles all ids into deck', () => {
    const s = newGame(cards, mulberry32(1));
    expect([...s.deck].sort()).toEqual(['a', 'b', 'c']);
    expect(s.phase).toBe('lobby');
    expect(s.round).toBe(0);
    expect(s.used).toEqual([]);
    expect(s.rules).toEqual([]);
  });
});

describe('drawNext', () => {
  it('substitutes distinct players and all occurrences', () => {
    const only: Card[] = [cards[1]];
    for (let seed = 1; seed < 20; seed++) {
      const rng = mulberry32(seed);
      const s = drawNext(newGame(only, rng), only, players, rng);
      expect(s.phase).toBe('card');
      expect(s.round).toBe(1);
      expect(s.current!.text).not.toContain('{');
      const [t1, t2] = s.current!.targets;
      expect(t1).not.toBe(t2);
      const n1 = players.find((p) => p.id === t1)!.name;
      const n2 = players.find((p) => p.id === t2)!.name;
      expect(s.current!.text).toBe(`${n1} og ${n2} skåler. ${n1} drikker først.`);
    }
  });

  it('clears result and moves id from deck to used', () => {
    const rng = mulberry32(3);
    let s = newGame(cards, rng);
    s = { ...s, result: { loserIds: ['p1'] }, phase: 'result' };
    s = drawNext(s, cards, players, rng);
    expect(s.result).toBeUndefined();
    expect(s.phase).toBe('card');
    expect(s.deck).toHaveLength(2);
    expect(s.used).toEqual([s.current!.card.id]);
  });

  it('reshuffles when empty', () => {
    const rng = mulberry32(5);
    let s = newGame(cards, rng);
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
      s = drawNext(s, cards, players, rng);
      seen.push(s.current!.card.id);
    }
    expect(s.round).toBe(7);
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
    expect(new Set(seen.slice(3, 6)).size).toBe(3);
  });

  it('skips cards needing two players when only one exists', () => {
    const one = [players[0]];
    for (let seed = 1; seed < 15; seed++) {
      const rng = mulberry32(seed);
      let s = newGame(cards, rng);
      for (let i = 0; i < 6; i++) {
        s = drawNext(s, cards, one, rng);
        expect(s.current!.card.id).not.toBe('b');
      }
    }
  });

  it('regel defaults to 4 cards', () => {
    const regel: Card = { id: 'r', type: 'regel', text: 'Ingen siger navne.' };
    const rng = mulberry32(2);
    const s = drawNext(newGame([regel], rng), [regel], players, rng);
    expect(s.rules[0].untilCard).toBe(4);
    expect(s.rules[0].text).not.toContain('{');
  });
});

describe('tally', () => {
  it('with tie picks all tied', () => {
    expect(
      tally([{ target_id: 'a' }, { target_id: 'b' }, { target_id: 'a' }, { target_id: 'b' }, { target_id: 'c' }]).sort(),
    ).toEqual(['a', 'b']);
  });
  it('single winner', () => {
    expect(tally([{ target_id: 'a' }, { target_id: 'b' }, { target_id: 'a' }])).toEqual(['a']);
  });
  it('empty returns []', () => {
    expect(tally([])).toEqual([]);
  });
});

describe('DEFAULT_CARDS', () => {
  it('has >=50 per type, unique ids, valid placeholders', async () => {
    const { DEFAULT_CARDS } = await import('./cards');
    for (const t of ['mest', 'udfordring', 'aldrig', 'regel'] as const) {
      expect(DEFAULT_CARDS.filter((c) => c.type === t).length).toBeGreaterThanOrEqual(50);
    }
    // spiller cards are interchangeable (the player and the amount are rolled at draw time)
    const named = DEFAULT_CARDS.filter((c) => c.type !== 'spiller' && c.type !== 'giv');
    expect(new Set(named.map((c) => c.text)).size).toBe(named.length);
    expect(DEFAULT_CARDS.some((c) => c.type === 'hvemvar')).toBe(false);
    expect(DEFAULT_CARDS.filter((c) => c.type === 'spiller').length).toBeGreaterThanOrEqual(40);
    expect(new Set(DEFAULT_CARDS.map((c) => c.id)).size).toBe(DEFAULT_CARDS.length);
    for (const c of DEFAULT_CARDS) {
      expect(c.text.replace(/\{spiller2?\}/g, '')).not.toMatch(/[{}]/);
      if (c.text.includes('{spiller2}')) expect(c.text).toContain('{spiller}');
      if (c.type === 'regel') expect(c.rounds).toBeGreaterThanOrEqual(3);
      if (c.type === 'regel') expect(c.rounds).toBeLessThanOrEqual(8);
      if (c.type === 'aldrig') expect(c.text.startsWith('Jeg har aldrig ')).toBe(true);
    }
  });
});

describe('hvem cards', () => {
  it('has ≥40 unique "Hvem i dette rum" cards', async () => {
    const { DEFAULT_CARDS } = await import('./cards');
    const hvem = DEFAULT_CARDS.filter((c) => c.type === 'hvem');
    expect(hvem.length).toBeGreaterThanOrEqual(40);
    expect(new Set(hvem.map((c) => c.text)).size).toBe(hvem.length);
    for (const c of hvem) {
      expect(c.id).toMatch(/^hvem-\d\d$/);
      expect(c.text.startsWith('Hvem i dette rum')).toBe(true);
      expect(c.text.endsWith('?')).toBe(true);
      expect(c.text).not.toContain('mest tilbøjelig');
    }
  });
  it('isVoteCard covers mest and hvem only', async () => {
    const { isVoteCard } = await import('./types');
    expect(isVoteCard('mest')).toBe(true);
    expect(isVoteCard('hvem')).toBe(true);
    expect(isVoteCard('regel')).toBe(false);
    expect(isVoteCard(undefined)).toBe(false);
  });
});

describe('reshuffle no immediate repeat', () => {
  it('never redraws the just-played card right after a reshuffle', () => {
    for (let seed = 1; seed < 60; seed++) {
      const rng = mulberry32(seed);
      let s = newGame(cards, rng);
      let prev = '';
      for (let i = 0; i < 12; i++) {
        s = drawNext(s, cards, players, rng);
        expect(s.current!.card.id).not.toBe(prev);
        prev = s.current!.card.id;
      }
    }
  });
});

describe('custom cards entering a running deck', () => {
  const defaults: Card[] = Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, type: 'udfordring', text: `D${i}` }));
  const custom: Card[] = Array.from({ length: 4 }, (_, i) => ({ id: `c-${i}-a`, type: 'udfordring', text: `C${i}` }));
  const ps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];

  it('cards missing from the deck are mixed in and eventually drawn', () => {
    const rng = mulberry32(7);
    let s = newGame(defaults, rng);
    const all = [...defaults, ...custom];
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      s = drawNext(s, all, ps, rng);
      seen.add(s.current!.card.id);
    }
    expect(custom.some((c) => seen.has(c.id))).toBe(true);
  });

  it('ids unknown to this phone are kept, never drawn', () => {
    const rng = mulberry32(3);
    let s = newGame([...defaults, ...custom], rng);
    for (let i = 0; i < 40; i++) {
      s = drawNext(s, defaults, ps, rng);
      expect(s.current!.card.id.startsWith('d')).toBe(true);
    }
    const ids = new Set([...s.deck, ...s.used]);
    for (const c of custom) expect(ids.has(c.id)).toBe(true);
  });
});

describe('regler v2', () => {
  const mk = (n: number, type: Card['type'], extra: Partial<Card> = {}): Card[] =>
    Array.from({ length: n }, (_, i) => ({ id: `${type}${i}`, type, text: `${type} ${i}`, ...extra }));
  const draw = (s: GameState, all: Card[], first?: string) => {
    if (first) s = { ...s, deck: [first, ...s.deck.filter((d) => d !== first)] };
    return drawNext(s, all, players, mulberry32(1));
  };
  const fresh = (all: Card[]) => newGame(all, mulberry32(4));

  it('rule lasts min(rounds,4) cards, counted in cards not rounds', () => {
    const all = [...mk(1, 'regel', { rounds: 8 }), ...mk(12, 'mest')];
    let s = draw(fresh(all), all, 'regel0');
    expect(s.rules[0].untilCard).toBe(4);
    expect(s.cards).toBe(1);
    s = { ...s, round: s.round + 5 }; // a mini-game bumps round, not cards
    for (let i = 0; i < 3; i++) s = draw(s, all);
    expect(s.cards).toBe(4);
    expect(s.rules).toHaveLength(1);
    expect(s.expiredRules).toEqual([]);
    s = draw(s, all);
    expect(s.rules).toHaveLength(0);
    expect(s.expiredRules).toEqual([expect.stringContaining('regel')]);
    s = draw(s, all);
    expect(s.expiredRules).toEqual([]);
  });
  it('short rounds respected', () => {
    const all = [...mk(1, 'regel', { rounds: 2 }), ...mk(5, 'mest')];
    expect(draw(fresh(all), all, 'regel0').rules[0].untilCard).toBe(2);
  });
  it('max 2 rules, oldest dropped when a third arrives (fallback)', () => {
    const only = mk(3, 'regel', { rounds: 4 });
    let s = draw(fresh(only), only);
    s = draw(s, only);
    expect(s.rules).toHaveLength(2);
    const oldest = s.rules[0].text;
    s = draw(s, only);
    expect(s.rules).toHaveLength(2);
    expect(s.rules.map((r) => r.text)).not.toContain(oldest);
    expect(s.rules[1].text).toBe(s.current!.text);
    expect(s.expiredRules).toContain(oldest);
  });
  it('regel skipped while 2 rules are active', () => {
    const all = [...mk(2, 'regel'), ...mk(8, 'mest')];
    const base = fresh(all);
    const s0: GameState = { ...base, cards: 20, rules: [
      { text: 'a', untilRound: 99, untilCard: 25 }, { text: 'b', untilRound: 99, untilCard: 25 }] };
    const s = draw(s0, all, 'regel0');
    expect(s.current!.card.type).toBe('mest');
    expect(s.deck).toContain('regel0');
    expect(s.rules).toHaveLength(2);
  });
  it('cooldown: regel skipped within 4 cards, stays in deck', () => {
    const all = [...mk(2, 'regel'), ...mk(10, 'mest')];
    let s = draw(fresh(all), all, 'regel0');
    expect(s.lastRuleCard).toBe(1);
    s = draw({ ...s, rules: [] }, all, 'regel1'); // card 2
    expect(s.current!.card.type).toBe('mest');
    expect(s.deck).toContain('regel1');
    s = draw(s, all, 'regel1'); // card 3
    s = draw(s, all, 'regel1'); // card 4
    s = draw(s, all, 'regel1'); // card 5: 5-1=4 still cooling
    expect(s.cards).toBe(5);
    expect(s.current!.card.type).toBe('mest');
  });
  it('after cooldown a regel may be drawn', () => {
    const all = [...mk(2, 'regel'), ...mk(10, 'mest')];
    let s = draw(fresh(all), all, 'regel0');
    s = { ...s, cards: 5, rules: [] };
    s = draw(s, all, 'regel1');
    expect(s.current!.card.type).toBe('regel');
    expect(s.lastRuleCard).toBe(6);
  });
  it('deadlock fallback: only regel cards playable', () => {
    const only = mk(3, 'regel');
    let s = draw(fresh(only), only);
    s = draw(s, only);
    expect(s.current!.card.type).toBe('regel');
  });
  it('v1 rules (no untilCard) expire by round', () => {
    const all = mk(8, 'mest');
    let s: GameState = { ...fresh(all), round: 2, rules: [{ text: 'gammel', untilRound: 4 }] };
    s = draw(s, all); // round 3
    expect(s.rules).toHaveLength(1);
    s = draw(s, all); // round 4
    expect(s.rules).toHaveLength(1);
    s = draw(s, all); // round 5
    expect(s.rules).toHaveLength(0);
    expect(s.expiredRules).toEqual(['gammel']);
  });
});

describe('ruleCardsLeft / removeRule', () => {
  const st = (over: Partial<GameState>): GameState => ({ phase: 'card', round: 9, deck: [], used: [], rules: [], ...over });
  it('counts cards (v2) and rounds (v1)', () => {
    expect(ruleCardsLeft({ text: 'x', untilRound: 99, untilCard: 6 }, st({ cards: 6 }))).toBe(1);
    expect(ruleCardsLeft({ text: 'x', untilRound: 12, untilCard: 8 }, st({ cards: 6 }))).toBe(3);
    expect(ruleCardsLeft({ text: 'x', untilRound: 11 }, st({ round: 9 }))).toBe(3);
  });
  it('removeRule drops one and reports it', () => {
    const s = removeRule(st({ rules: [{ text: 'a', untilRound: 9 }, { text: 'b', untilRound: 9 }] }), 'a');
    expect(s.rules.map((r) => r.text)).toEqual(['b']);
    expect(s.expiredRules).toEqual(['a']);
  });
  it('removeRule is by text, not position, and ignores unknown text', () => {
    const base = st({ rules: [{ text: 'a', untilRound: 9 }, { text: 'b', untilRound: 9 }] });
    expect(removeRule(base, 'b').rules.map((r) => r.text)).toEqual(['a']);
    expect(removeRule(base, 'zzz')).toBe(base);
  });
});

describe('max two of the same type in a row', () => {
  const mk = (type: Card['type'], n: number): Card[] => Array.from({ length: n }, (_, i) => ({ id: `${type}-${i}`, type, text: `${type} ${i}` }));
  const run = (pool: Card[], seed: number, draws: number, ps: Player[] = players): string[] => {
    const rng = mulberry32(seed);
    let s = newGame(pool, rng);
    const types: string[] = [];
    for (let i = 0; i < draws; i++) {
      s = drawNext(s, pool, ps, rng);
      types.push(s.current!.card.type);
    }
    return types;
  };
  const maxRun = (t: string[]) => {
    let best = 0, cur = 0;
    t.forEach((x, i) => { cur = i && t[i - 1] === x ? cur + 1 : 1; best = Math.max(best, cur); });
    return best;
  };

  it('holds over 2000 draws of the real deck', async () => {
    const { DEFAULT_CARDS } = await import('./cards');
    for (const seed of [1, 2, 3]) expect(maxRun(run(DEFAULT_CARDS, seed, 2000))).toBeLessThanOrEqual(2);
  });
  it('holds with a heavily skewed deck', () => {
    const pool = [...mk('mest', 40), ...mk('aldrig', 2), ...mk('udfordring', 3)];
    for (const seed of [1, 2, 3, 4]) expect(maxRun(run(pool, seed, 2000))).toBeLessThanOrEqual(2);
  });
  it('allows repeats when only one type is playable', () => {
    const t = run(mk('mest', 10), 5, 50);
    expect(t.every((x) => x === 'mest')).toBe(true);
  });
  it('old states without history still draw, and history is kept across auto-events', () => {
    const pool = [...mk('mest', 5), ...mk('aldrig', 5)];
    const rng = mulberry32(9);
    let s = newGame(pool, rng);
    expect(s.recentTypes).toBeUndefined();
    s = drawNext(s, pool, players, rng);
    expect(s.recentTypes).toHaveLength(1);
    const after = { ...s, phase: 'game' as const, current: undefined };
    expect(drawNext(after, pool, players, rng).recentTypes).toHaveLength(2);
  });
  it('drikhvis cards use the shared statement pool and skip recently played statements', async () => {
    const { DEFAULT_CARDS } = await import('./cards');
    const { STATEMENTS } = await import('./games/drikhvisContent');
    const dh = DEFAULT_CARDS.filter((c) => c.type === 'drikhvis');
    expect(dh.length).toBeGreaterThanOrEqual(40);
    for (const c of dh) expect(STATEMENTS).toContain(c.text);
    const used = dh.slice(0, dh.length - 1).map((c) => Number(c.id.split('-')[1]));
    const only = dh;
    const rng = mulberry32(4);
    const s = drawNext({ ...newGame(only, rng), drikhvisUsed: used }, only, players, rng);
    expect(s.current!.card.id).toBe(dh[dh.length - 1].id);
  });
});

describe('spiller card', () => {
  const sp: Card[] = [{ id: 's1', type: 'spiller', text: '{spiller} drikker' }];
  const draw = (st: GameState, seed: number) => {
    const rng = mulberry32(seed);
    return drawNext(st, sp, players, rng);
  };
  it('stores a present player and sips on current, text names them', () => {
    const rng = mulberry32(3);
    const s = drawNext(newGame(sp, rng), sp, players, rng);
    const sc = s.current!.spiller!;
    expect(players.map((p) => p.id)).toContain(sc.playerId);
    expect(sc.sips).toBeGreaterThanOrEqual(1);
    expect(sc.sips).toBeLessThanOrEqual(10);
    expect(s.current!.targets).toEqual([sc.playerId]);
    expect(s.current!.text).toContain(players.find((p) => p.id === sc.playerId)!.name);
  });
  it('hygge never rolls a bunder, doed rolls them sometimes', () => {
    let doedBunders = 0;
    for (let seed = 1; seed < 300; seed++) {
      const base = newGame(sp, mulberry32(seed));
      expect(draw({ ...base, settings: { level: 'hygge' } }, seed).current!.spiller!.sips).toBeLessThanOrEqual(5);
      if (draw({ ...base, settings: { level: 'doed' } }, seed).current!.spiller!.sips === 10) doedBunders++;
    }
    expect(doedBunders).toBeGreaterThan(10);
  });
  it('the same player gets no second bunder within 10 cards', () => {
    const solo: Player[] = [{ id: 'p1', name: 'Anders' }];
    const always = () => 0; // rng 0 → bunder roll hits
    let st = newGame(sp, always);
    const got: number[] = [];
    for (let i = 0; i < 25; i++) {
      st = drawNext({ ...st, settings: { level: 'doed' } }, sp, solo, always);
      if (st.current!.spiller!.sips === 10) got.push(st.cards!);
      else expect(st.current!.spiller!.sips).toBeLessThan(10);
    }
    expect(got.length).toBeGreaterThan(1);
    for (let i = 1; i < got.length; i++) expect(got[i] - got[i - 1]).toBeGreaterThanOrEqual(10);
  });
  it('prefers another player for a bunder when one is eligible', () => {
    const base: GameState = { ...newGame(sp, mulberry32(1)), cards: 5, lastBunder: { p1: 4, p2: 4 }, settings: { level: 'doed' } };
    for (let seed = 1; seed < 40; seed++) {
      const s = drawNext(base, sp, players, () => 0);
      if (s.current!.spiller!.sips === 10) expect(s.current!.spiller!.playerId).toBe('p3');
    }
  });
});

describe('max 2 same type in a row incl. custom cards', () => {
  it('never draws three of one type while others exist', () => {
    const many: Card[] = [
      ...Array.from({ length: 12 }, (_, i) => ({ id: `c-${i}-a`, type: 'hvemvar' as const, text: `Q${i} || a` })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `c-${i}-b`, type: 'udfordring' as const, text: `U${i}` })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, type: 'spiller' as const, text: '{spiller} drikker' })),
    ];
    for (let seed = 1; seed < 15; seed++) {
      const rng = mulberry32(seed);
      let st = newGame(many, rng);
      const types: string[] = [];
      for (let i = 0; i < 60; i++) {
        st = drawNext(st, many, players, rng);
        types.push(st.current!.card.type);
      }
      for (let i = 2; i < types.length; i++) expect(types[i] === types[i - 1] && types[i] === types[i - 2]).toBe(false);
    }
  });
});

describe('own cards are boosted', () => {
  it('draws a custom card within the first ~20 draws in most games', async () => {
    const { DEFAULT_CARDS: CARDS } = await import('./cards');
    const custom = { id: 'c-1', type: 'udfordring' as const, text: 'Intern joke' };
    const players = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, name: 'P' + i })) as never;
    let hits = 0;
    for (let g = 0; g < 200; g++) {
      let st = newGame([...CARDS, custom]);
      for (let i = 0; i < 20; i++) {
        st = drawNext(st, [...CARDS, custom], players);
        if (st.current?.card.id === 'c-1') { hits++; break; }
      }
    }
    expect(hits).toBeGreaterThan(150);
  });
});

describe('giv card (Del ud)', () => {
  const givCards: Card[] = [{ id: 'giv-0', type: 'giv', text: '{spiller} må dele tår ud' }];
  const mk = (): GameState => ({ ...newGame(givCards), phase: 'lobby' });
  const ps: Player[] = [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Bo' }, { id: 'c', name: 'Cæsar' }];
  it('fixes the giver and 2–6 sips at draw time (scaled by drink level)', () => {
    const s = drawNext(mk(), givCards, ps, () => 0.5);
    const g = s.current!.giv!;
    expect(ps.map((p) => p.id)).toContain(g.playerId);
    expect(g.sips).toBe(4);
    expect(s.current!.text).toBe(`${ps.find((p) => p.id === g.playerId)!.name} må dele 4 tår ud`);
    expect(s.current!.targets).toEqual([g.playerId]);
    expect(drawNext({ ...mk(), settings: { level: 'doed' } }, givCards, ps, () => 0.5).current!.giv!.sips).toBe(8);
    expect(drawNext({ ...mk(), settings: { level: 'hygge' } }, givCards, ps, () => 0.5).current!.giv!.sips).toBe(2);
  });
  it('needs a second player to give to', () => {
    expect(() => drawNext(mk(), givCards, [ps[0]], () => 0.5)).toThrow();
  });
  it('built-in deck has giv cards and the same type never comes 3× in a row', () => {
    expect(DEFAULT_CARDS.filter((c) => c.type === 'giv').length).toBeGreaterThanOrEqual(40);
    let s = mk();
    s = { ...newGame(DEFAULT_CARDS), phase: 'lobby' };
    const types: string[] = [];
    for (let i = 0; i < 80; i++) { s = drawNext(s, DEFAULT_CARDS, ps); types.push(s.current!.card.type); }
    for (let i = 2; i < types.length; i++) expect(types[i] === types[i - 1] && types[i] === types[i - 2]).toBe(false);
    expect(types).toContain('giv');
  });
});

import { SPICY_CARDS } from './spicyCards';
describe('spicy kort', () => {
  const ps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const pool = [...SPICY_CARDS, { id: 'mest-x', type: 'mest' as const, text: 'Hvem er mest?' }];
  it('trækkes aldrig, når spicy er slået fra', () => {
    let st = newGame(pool);
    for (let i = 0; i < 40; i++) {
      st = drawNext(st, pool, ps);
      expect(st.current!.card.id.startsWith('spicy-')).toBe(false);
    }
  });
  it('trækkes, når spicy er slået til', () => {
    let st: GameState = { ...newGame(pool), settings: { spicy: true } };
    let seen = false;
    for (let i = 0; i < 40; i++) {
      st = drawNext(st, pool, ps);
      if (st.current!.card.id.startsWith('spicy-')) seen = true;
    }
    expect(seen).toBe(true);
  });
  it('har unikke id’er', () => {
    expect(new Set(SPICY_CARDS.map((c) => c.id)).size).toBe(SPICY_CARDS.length);
  });
});

import { OFFENSIVE_CARDS } from './spicyCards';
describe('offensive kort', () => {
  const ps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const pool = [...OFFENSIVE_CARDS, { id: 'mest-x', type: 'mest' as const, text: 'Hvem er mest?' }];
  it('kun med, når offensiv er slået til', () => {
    let off = newGame(pool);
    let on: GameState = { ...newGame(pool), settings: { offensive: true } };
    let seen = false;
    for (let i = 0; i < 40; i++) {
      off = drawNext(off, pool, ps);
      expect(off.current!.card.id.startsWith('off-')).toBe(false);
      on = drawNext(on, pool, ps);
      if (on.current!.card.id.startsWith('off-')) seen = true;
    }
    expect(seen).toBe(true);
  });
});

describe('cardLabel', () => {
  it('counts cards, so a long mini-game (many rounds) does not make the number jump', () => {
    const s = { ...newGame([]), phase: 'card' as const, round: 16, cards: 7 };
    expect(cardLabel(s)).toBe('Kort 7');
  });
});
