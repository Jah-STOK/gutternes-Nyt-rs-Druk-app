export type GameKind = 'vandfald' | 'kongen' | 'rodsort' | 'sandhed' | 'forsaet' | 'quiz';

export interface VandfaldRound {
  kind: 'vandfald';
  starterId: string;
  direction: 'med' | 'mod';
}

export interface SandhedRound {
  kind: 'sandhed';
  playerId: string;
  choice?: 'sandhed' | 'konsekvens';
  text?: string;
}

/** Card codes look like 'H10', 'SA', 'DK'. */
export interface KongenRound {
  kind: 'kongen';
  deck: string[];
  drawn: string[];
  kings: number;
  current?: string;
  extra?: string;
}

export interface RodSortRound {
  kind: 'rodsort';
  playerId: string;
  deck: string[];
  stage: 'farve' | 'hojlav';
  prev?: string;
  current?: string;
  guess?: string;
  correct?: boolean;
}

export interface ForsaetRound {
  kind: 'forsaet';
  stage: 'skriv' | 'gaet' | 'svar';
  /** Player ids whose answer is shown. */
  order: string[];
  index: number;
  writeRound?: number;
}

export interface QuizRound {
  kind: 'quiz';
  qIndex: number;
  questionIds: number[];
  reveal: boolean;
}

export type GameRound = VandfaldRound | KongenRound | RodSortRound | SandhedRound | ForsaetRound | QuizRound;
