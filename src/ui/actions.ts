import { drawNext, tally } from '../game/logic';
import { shouldAutoImposter, startImposter, topVoted } from '../game/imposter';
import { loadCustomCards } from '../net/cards';
import { claimHost, leaveRoom, setState, vote } from '../net/room';
import type { RoomSnapshot } from '../net/room';
import type { Card, GameState } from '../game/types';
import { getRoomCards } from './game';
import { errorMessage, flash } from './render';
import type { Actions } from './types';
import { currentVotes } from './viewModel';

/** Host-side state transition for "Vis resultat" (pure given a snapshot). */
export function resultState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const votes = currentVotes(snap);
  if (st.imposter) {
    return {
      ...st,
      phase: 'result',
      imposter: { ...st.imposter, revealed: true },
      result: { loserIds: topVoted(votes, st.imposter.imposterIds.length) },
    };
  }
  return { ...st, phase: 'result', result: { loserIds: tally(votes) } };
}

export function nextState(snap: RoomSnapshot, cards: Card[] = getRoomCards()): GameState {
  const st = snap.room.state;
  const { players } = snap;
  if (shouldAutoImposter(st.round + 1, players.length)) return startImposter(st, players);
  return drawNext(st, cards, players);
}

export function makeActions(
  getCode: () => string,
  getSnap: () => RoomSnapshot | null,
  patchVotes: (target: string) => void,
  onLeave: () => void,
  setBusy: (b: boolean) => void = () => undefined,
  onOurCards: () => void = () => undefined,
): Actions {
  let busy = false;
  let token = 0;
  /** Host state writes: one at a time, disabling host buttons; 10s safety timeout clears a stuck flag. */
  const run = async (fn: (snap: RoomSnapshot, code: string) => Promise<void> | void) => {
    const snap = getSnap();
    if (!snap || busy) return;
    busy = true;
    setBusy(true);
    const mine = ++token;
    const clear = () => {
      if (token !== mine || !busy) return;
      busy = false;
      setBusy(false);
    };
    const timer = setTimeout(clear, 10_000);
    try {
      await fn(snap, getCode());
    } catch (e) {
      flash(errorMessage(e));
    } finally {
      clearTimeout(timer);
      clear();
    }
  };
  /** Votes, claimHost and leave are not host writes and must never be dropped by the busy guard. */
  const free = async (fn: (snap: RoomSnapshot, code: string) => Promise<void> | void) => {
    const snap = getSnap();
    if (!snap) return;
    try {
      await fn(snap, getCode());
    } catch (e) {
      flash(errorMessage(e));
    }
  };
  return {
    start: () =>
      void run(async (s, c) => {
        await loadCustomCards();
        await setState(c, drawNext(s.room.state, getRoomCards(), s.players));
      }),
    next: () => void run((s, c) => setState(c, nextState(s))),
    imposterRound: () => void run((s, c) => setState(c, startImposter(s.room.state, s.players))),
    showResult: () => void run((s, c) => setState(c, resultState(s))),
    startVoting: () =>
      void run((s, c) => {
        const im = s.room.state.imposter;
        if (!im) return;
        return setState(c, { ...s.room.state, imposter: { ...im, revealed: false, voting: true } });
      }),
    vote: (target) =>
      void free(async (s, c) => {
        await vote(c, s.room.state.round, target);
        patchVotes(target);
      }),
    ourCards: onOurCards,
    claimHost: () => void free((_s, c) => claimHost(c)),
    leave: () => {
      if (!confirm('Vil du forlade spillet?')) return;
      void free(async (_s, c) => {
        await leaveRoom(c).catch(() => undefined);
        onLeave();
      });
    },
  };
}
