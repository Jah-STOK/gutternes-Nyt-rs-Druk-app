import type { RoomSnapshot } from '../net/room';
import type { AutoSettings } from '../game/types';

import type { Team } from '../game/games/flipcup';
import type { GameKind } from '../game/games/types';

export interface Actions {
  start(): void;
  next(): void;
  imposterRound(): void;
  showResult(): void;
  startVoting(): void;
  vote(targetId: string): void;
  playGame(kind: GameKind): void;
  backToCards(): void;
  sandhedSkip(): void;
  kongenDraw(): void;
  rodsortNext(): void;
  rodsortSkip(): void;
  rodsortContinue(): void;
  forsaetGaet(): void;
  forsaetReveal(): void;
  forsaetNext(): void;
  quizReveal(): void;
  quizNext(): void;
  tosandhederReveal(): void;
  tosandhederNext(): void;
  flipcupSkip(team: Team): void;
  flipcupRematch(): void;
  hvemvarReveal(): void;
  /** Host fallback for a "Del ud" card: split the sips at random. */
  givRandom(): void;
  drikhvisNext(): void;
  drikhvisPause(): void;
  drikhvisAgain(): void;
  /** A function receives the latest settings at write time. */
  setAutoSettings(patch: AutoSettings | ((cur: AutoSettings | undefined) => AutoSettings)): void;
  removeRule(text: string): void;
  /** Resolves true when the write succeeded (demo noop returns undefined). */
  answer(value: string): Promise<boolean> | void;
  claimHost(): void;
  leave(): void;
  ourCards(): void;
  /** Tap "Klar ✓" (true) or take it back (false) on the current round. */
  setReady(on: boolean): void;
  /** Host fallback: advance now although not everybody is ready. */
  advanceNow(): void;
  /** Host fallback: reveal now although not everybody has answered. */
  revealNow(): void;
  /** Host: end the game for everybody and delete the room (asks for confirmation). */
  endGame(): void;
}

export interface RoomCtx {
  code: string;
  me: string;
  snap: RoomSnapshot;
  /** A host write is in flight: host buttons are disabled. */
  busy?: boolean;
  actions: Actions;
}
