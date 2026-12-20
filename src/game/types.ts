export type CardType = 'mest' | 'udfordring' | 'aldrig' | 'regel';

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

export interface GameState {
  phase: 'lobby' | 'card' | 'result' | 'midnight';
  round: number;
  deck: string[];
  used: string[];
  current?: { card: Card; text: string; targets: string[] };
  rules: ActiveRule[];
  result?: { loserIds: string[] };
}
