export type CardType = 'mest' | 'hvem' | 'udfordring' | 'aldrig' | 'regel' | 'drikhvis' | 'spiller' | 'hvemvar' | 'giv';

/** Cards where everybody votes on a player. */
export function isVoteCard(type: CardType | undefined): boolean {
  return type === 'mest' || type === 'hvem';
}

import type { GameKind, GameRound } from './games/types';
import type { DrinkLevel } from './sips';

export interface Card {
  id: string;
  type: CardType;
  /** May contain {spiller} and {spiller2}. */
  text: string;
  rounds?: number;
}

export interface Player {
  id: string;
  name: string;
  /** Not seen for a minute (set from players.last_seen when the snapshot is read; never stored in GameState). */
  away?: boolean;
  /** Closed the page a moment ago (players.closing_at). */
  closing?: boolean;
}

export interface ActiveRule {
  text: string;
  /** v1 rules expire by round. */
  untilRound: number;
  /** v2 rules expire by the drawn-card counter (mini-games don't distort it). */
  untilCard?: number;
}

export interface ImposterRound {
  category: string;
  word: string;
  imposterIds: string[];
  revealed: boolean;
  /** Host has opened the vote (after everyone said their word). */
  voting?: boolean;
}

/** Host-controlled random appearance of mini-games / imposter rounds; missing = defaults (all games, normal). */
export interface AutoSettings {
  /** Games allowed to pop up on their own (default: all implemented). */
  autoGames?: GameKind[];
  /** Chance per drawn card that a mini-game starts instead (default 0.14). */
  autoChance?: number;
  /** Chance per drawn card that an imposter round starts instead (default 0.08). */
  imposterChance?: number;
  /** Drinking intensity (default normal). */
  level?: DrinkLevel;
  /** Spicy 🌶️ cards in the deck (default off). */
  spicy?: boolean;
  /** Offensiv 😈 cards in the deck (default off). */
  offensive?: boolean;
}

export interface GameState {
  /** Version of the host app that last wrote the state (absent in v1). */
  v?: number;
  /** Counts every write, so a write built on an older picture of the room is refused (absent before the first one). */
  seq?: number;
  /** Normal cards drawn so far (cadence for auto imposter/game); missing in v1 = round. */
  cards?: number;
  phase: 'lobby' | 'card' | 'result' | 'midnight' | 'imposter' | 'game' | 'ended';
  round: number;
  deck: string[];
  used: string[];
  current?: {
    card: Card;
    text: string;
    targets: string[];
    /** 'spiller' card: who drinks how much (final, level already applied), fixed at draw time. */
    spiller?: { playerId: string; sips: number };
    /** 'giv' card ("Del ud"): who may hand out how many sips (fixed at draw time); `split` = receiver id → sips once locked. */
    giv?: { playerId: string; sips: number; split?: Record<string, number> };
    /** 'hvemvar' card: typed answers locked at reveal (player id → text). */
    answers?: Record<string, string>;
  };
  rules: ActiveRule[];
  /** Card counter of the last drawn regel card (cooldown). */
  lastRuleCard?: number;
  /** Rules that ran out on the latest draw; cleared by the next draw. */
  expiredRules?: string[];
  result?: { loserIds: string[] };
  imposter?: ImposterRound;
  game?: GameRound;
  settings?: AutoSettings;
  /** Card counter at the last auto-started game/imposter (cooldown). */
  lastAutoCard?: number;
  lastAutoGame?: GameKind;
  /** Types of the last (up to 2) drawn normal cards; missing = no history. Auto-events leave it untouched. */
  recentTypes?: CardType[];
  /** "Drik hvis…" statement indexes already shown in this room (no repeats across rounds). */
  drikhvisUsed?: number[];
  /** Card counter at each player's last bunder (spiller card); the same player waits ≥10 cards. */
  lastBunder?: Record<string, number>;
}
