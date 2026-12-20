export type CardType = 'mest' | 'hvem' | 'udfordring' | 'aldrig' | 'regel' | 'drikhvis';

/** Cards where everybody votes on a player. */
export function isVoteCard(type: CardType | undefined): boolean {
  return type === 'mest' || type === 'hvem';
}

import type { GameKind, GameRound } from './games/types';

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
}

export interface GameState {
  /** Version of the host app that last wrote the state (absent in v1). */
  v?: number;
  /** Normal cards drawn so far (cadence for auto imposter/game); missing in v1 = round. */
  cards?: number;
  phase: 'lobby' | 'card' | 'result' | 'midnight' | 'imposter' | 'game';
  round: number;
  deck: string[];
  used: string[];
  current?: { card: Card; text: string; targets: string[] };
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
}
