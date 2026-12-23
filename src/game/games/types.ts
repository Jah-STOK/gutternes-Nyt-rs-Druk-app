export type GameKind = 'vandfald' | 'kongen' | 'rodsort' | 'sandhed' | 'forsaet' | 'quiz' | 'tosandheder' | 'flipcup' | 'drikhvis';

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
  /** Players who have had their turn (or were skipped) before `playerId`. Missing = nobody yet. */
  played?: string[];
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

export interface TosandhederRound {
  kind: 'tosandheder';
  /** Shuffled player ids; everybody tells once. */
  order: string[];
  idx: number;
  stage: 'tell' | 'reveal';
  /** state.round of each teller (index = idx); the teller's and the guessers' answers use it. */
  rounds: number[];
  /** Locked at reveal: the number of the lie (1-3) and each guesser's pick. */
  lie?: number;
  guesses?: Record<string, number>;
}

/** Team relay. Slot order = player ids (the smaller team's first player appears twice when the count is odd). */
export interface FlipcupRound {
  kind: 'flipcup';
  stage: 'play' | 'done';
  teamA: string[];
  teamB: string[];
  winner?: 'A' | 'B';
  /** Skipped slot keys: team A slot i = i, team B slot i = 1000 + i. */
  skipped: number[];
  /** state.round the landings (answers) belong to. */
  round: number;
}

/** "Drik hvis…": the host reads statements aloud; the same statement shows on every phone and auto-advances. */
export interface DrikhvisRound {
  kind: 'drikhvis';
  stage: 'play' | 'done';
  /** Indexes into STATEMENTS, in the order they are shown. */
  ids: number[];
  idx: number;
  /** Epoch ms when the current statement appeared (the timer bar is keyed on it). */
  startedAt: number;
  paused?: boolean;
  /** Time already spent on the current statement while paused. */
  elapsedMs?: number;
}

export type GameRound = VandfaldRound | KongenRound | RodSortRound | SandhedRound | ForsaetRound | QuizRound | TosandhederRound | FlipcupRound | DrikhvisRound;
