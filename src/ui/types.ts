import type { RoomSnapshot } from '../net/room';

export interface Actions {
  start(): void;
  next(): void;
  imposterRound(): void;
  showResult(): void;
  startVoting(): void;
  vote(targetId: string): void;
  claimHost(): void;
  leave(): void;
  ourCards(): void;
}

export interface RoomCtx {
  code: string;
  me: string;
  snap: RoomSnapshot;
  /** A host write is in flight: host buttons are disabled. */
  busy?: boolean;
  actions: Actions;
}
