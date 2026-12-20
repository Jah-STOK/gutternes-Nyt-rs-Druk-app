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
  /** Index of the current question; equals questionIds.length on the summary screen. */
  qIndex: number;
  questionIds: number[];
  /** Round number of each question, parallel to questionIds (grows as the quiz progresses). */
  rounds: number[];
  reveal: boolean;
  /** Answers locked at reveal, per question (parallel to questionIds); later taps don't count. */
  picks?: Record<string, string>[];
}

export type GameRound = VandfaldRound | KongenRound | RodSortRound | SandhedRound | ForsaetRound | QuizRound;
