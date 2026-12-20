export type CardType = 'mest' | 'udfordring' | 'aldrig' | 'regel';

import type { GameRound } from './games/types';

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
  untilRound: number;
}

export interface ImposterRound {
  category: string;
  word: string;
  imposterIds: string[];
  revealed: boolean;
  /** Host has opened the vote (after everyone said their word). */
  voting?: boolean;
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
  result?: { loserIds: string[] };
  imposter?: ImposterRound;
  game?: GameRound;
}
