import { cardCount, drawNext, removeRule, tally } from '../game/logic';
import { startImposter, topVoted } from '../game/imposter';
import { loadCustomCards } from '../net/cards';
import { answer, claimHost, leaveRoom, readState, setState, vote } from '../net/room';
import type { RoomSnapshot } from '../net/room';
import type { AutoSettings, Card, GameState } from '../game/types';
import { decideAuto } from '../game/autoplay';
import { startGame } from '../game/games/framework';
import { forsaetWriters, startGaet } from '../game/games/forsaet';
import { isOption, nextQuiz } from '../game/games/quiz';
import { QUIZ } from '../game/games/quizQuestions';
import { hasNextTeller, nextTeller, revealTosandheder } from '../game/games/tosandheder';
import { finishFlipcup, rematchFlipcup, skipActive, winnerOf, type Team } from '../game/games/flipcup';
import { advanceDrikhvis, pauseDrikhvis, resumeDrikhvis } from '../game/games/drikhvis';
import { hvemvarOutcome, parseHvemvar } from '../game/hvemvar';
import { drawKongen } from '../game/games/kongen';
import { continueRodSort, isGuess, nextRodSort, resolveRodSort } from '../game/games/rodsort';
import { initSandhed, resolveSandhed } from '../game/games/sandhed';
import type { GameKind } from '../game/games/types';
import { getRoomCards } from './game';
import { eligible } from '../game/presence';
import { errorMessage, flash } from './render';
import type { Actions } from './types';
import { answersFor, currentVotes } from './viewModel';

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

export function nextState(snap: RoomSnapshot, cards: Card[] = getRoomCards(), rng: () => number = Math.random): GameState {
  const st = snap.room.state;
  const players = eligible(snap.players);
  // Random per draw (host settings), cooldown runs on the drawn-card counter (mini-games bump round internally).
  const c = cardCount(st) + 1;
  const pick = decideAuto(st, players.length, rng);
  if (pick?.type === 'imposter') return { ...startImposter(st, players, rng), cards: c, lastAutoCard: c };
  if (pick?.type === 'game') return { ...startGame(st, pick.kind, players, rng), cards: c, lastAutoCard: c, lastAutoGame: pick.kind };
  return drawNext(st, cards, players, rng);
}

/** Host: chosen player has answered sandhed/konsekvens → state with the text filled in, else null. */
export function sandhedResolveState(snap: RoomSnapshot): GameState | null {
  const st = snap.room.state;
  const g = st.game;
  if (st.phase !== 'game' || g?.kind !== 'sandhed' || g.choice) return null;
  const a = answersFor(snap, st.round).find((x) => x.player_id === g.playerId);
  if (!a || (a.value !== 'sandhed' && a.value !== 'konsekvens')) return null;
  return { ...st, game: resolveSandhed(g, a.value, eligible(snap.players)) };
}

/** Host: pick another player for sandhed/konsekvens. Bumps the round so old answers don't count. */
export function sandhedSkipState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'sandhed') throw new Error('Ingen sandhed-runde');
  return { ...st, round: st.round + 1, game: initSandhed(eligible(snap.players), Math.random, g.playerId) };
}

/** Host: chosen rød/sort player has guessed → state with the next card drawn, else null. */
export function rodsortResolveState(snap: RoomSnapshot): GameState | null {
  const st = snap.room.state;
  const g = st.game;
  if (st.phase !== 'game' || g?.kind !== 'rodsort' || g.guess !== undefined) return null;
  const a = answersFor(snap, st.round).find((x) => x.player_id === g.playerId);
  if (!a || !isGuess(a.value)) return null;
  const farve = a.value === 'rod' || a.value === 'sort';
  if (farve !== (g.stage === 'farve')) return null;
  return { ...st, game: resolveRodSort(g, a.value) };
}

/** Host: next/skip → another chosen player, stage farve. New round number so old guesses don't count. */
export function rodsortNextState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'rodsort') throw new Error('Ingen rød/sort-runde');
  return { ...st, round: st.round + 1, game: nextRodSort(g, eligible(snap.players)) };
}

/** Host: same player guesses again after a right guess (new round number). */
export function rodsortContinueState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'rodsort') throw new Error('Ingen rød/sort-runde');
  return { ...st, round: st.round + 1, game: continueRodSort(g) };
}

/** Host: "Gæt" – needs ≥3 writers. New round so the votes start clean; writeRound keeps the skriv answers. */
export function forsaetGaetState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'forsaet' || g.stage !== 'skriv') throw new Error('Ingen forsæt-runde');
  const writers = forsaetWriters(snap.answers, st.round, eligible(snap.players));
  return { ...st, round: st.round + 1, game: startGaet(g, st.round, writers) };
}

export function forsaetRevealState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'forsaet' || g.stage !== 'gaet') throw new Error('Ingen forsæt-runde');
  return { ...st, game: { ...g, stage: 'svar' } };
}

export function forsaetNextState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'forsaet' || g.stage !== 'svar' || g.index + 1 >= g.order.length) throw new Error('Ingen flere forsæt');
  return { ...st, round: st.round + 1, game: { ...g, stage: 'gaet', index: g.index + 1 } };
}

export function quizRevealState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'quiz' || g.qIndex >= g.questionIds.length || g.reveal) throw new Error('Ingen quiz-runde');
  const locked: Record<string, string> = {};
  for (const a of answersFor(snap, st.round)) if (isOption(a.value)) locked[a.player_id] = a.value;
  const picks = [...(g.picks ?? [])];
  picks[g.qIndex] = locked;
  return { ...st, game: { ...g, reveal: true, picks } };
}

export function quizNextState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'quiz' || (!g.reveal && QUIZ[g.questionIds[g.qIndex]])) throw new Error('Ingen quiz-runde');
  const n = nextQuiz(g, st.round);
  return { ...st, round: n.round, game: n.game };
}

export function tosandhederRevealState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'tosandheder') throw new Error('Ingen runde af To sandheder og en løgn');
  const present = eligible(snap.players).map((p) => p.id);
  return { ...st, game: revealTosandheder(g, answersFor(snap, g.rounds[g.idx]), present) };
}

export function tosandhederNextState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'tosandheder') throw new Error('Ingen runde af To sandheder og en løgn');
  const present = eligible(snap.players).map((p) => p.id);
  if (!hasNextTeller(g, present)) throw new Error('Ingen flere fortællere');
  const n = nextTeller(g, st.round, present);
  return { ...st, round: n.round, game: n.game };
}

/** Host: "Vis svar" on a hvemvar card – locks the typed answers into state (late taps don't count) and lists who drinks. */
export function hvemvarRevealState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const cur = st.current;
  if (st.phase !== 'card' || cur?.card.type !== 'hvemvar') throw new Error('Ingen Hvem var det-runde');
  const ids = eligible(snap.players).map((p) => p.id);
  const locked: Record<string, string> = {};
  for (const a of answersFor(snap, st.round)) locked[a.player_id] = a.value;
  const { drinkers } = hvemvarOutcome(locked, parseHvemvar(cur.text).answers, ids);
  return { ...st, phase: 'result', current: { ...cur, answers: locked }, result: { loserIds: drinkers } };
}

/** Host: a team's finished → stage 'done' with the winner, else null. */
export function flipcupResolveState(snap: RoomSnapshot): GameState | null {
  const st = snap.room.state;
  const g = st.game;
  if (st.phase !== 'game' || g?.kind !== 'flipcup' || g.stage !== 'play') return null;
  const w = winnerOf(g, answersFor(snap, g.round));
  return w ? { ...st, game: finishFlipcup(g, w) } : null;
}

export function flipcupSkipState(snap: RoomSnapshot, team: Team): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'flipcup' || g.stage !== 'play') throw new Error('Ingen Flip the cup-runde');
  return { ...st, game: skipActive(g, team, answersFor(snap, g.round)) };
}

export function flipcupRematchState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  if (st.game?.kind !== 'flipcup') throw new Error('Ingen Flip the cup-runde');
  return { ...st, round: st.round + 1, game: rematchFlipcup(eligible(snap.players), Math.random, st.round + 1) };
}

/**
 * Host: next "Drik hvis…" statement (auto timer and "Næste"). Every write bumps `round`, so a stale auto-advance
 * that lost a race against a button press is dropped by main's compare-and-set.
 */
export function drikhvisNextState(snap: RoomSnapshot, now: number = Date.now()): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'drikhvis' || g.stage !== 'play') throw new Error('Ingen Drik hvis-runde');
  return { ...st, round: st.round + 1, game: advanceDrikhvis(g, now) };
}

export function drikhvisPauseState(snap: RoomSnapshot, now: number = Date.now()): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'drikhvis' || g.stage !== 'play') throw new Error('Ingen Drik hvis-runde');
  return { ...st, round: st.round + 1, game: g.paused ? resumeDrikhvis(g, now) : pauseDrikhvis(g, now) };
}

/** Host "Én runde til": 10 fresh statements (none already used in this room while the pool lasts). */
export function drikhvisAgainState(snap: RoomSnapshot, rng: () => number = Math.random, now: number = Date.now()): GameState {
  const st = snap.room.state;
  if (st.game?.kind !== 'drikhvis') throw new Error('Ingen Drik hvis-runde');
  return startGame(st, 'drikhvis', eligible(snap.players), rng, now);
}

/** "Tilbage til kort": always a plain card (never an auto event) and the cooldown restarts from here. */
export function backToCardsState(snap: RoomSnapshot, cards: Card[] = getRoomCards(), rng: () => number = Math.random): GameState {
  const next = drawNext(snap.room.state, cards, eligible(snap.players), rng);
  return { ...next, lastAutoCard: cardCount(next) };
}

export function autoSettingsState(snap: RoomSnapshot, patch: AutoSettings | ((cur: AutoSettings | undefined) => AutoSettings)): GameState {
  const st = snap.room.state;
  const p = typeof patch === 'function' ? patch(st.settings) : patch;
  return { ...st, settings: { ...st.settings, ...p } };
}

export function removeRuleState(snap: RoomSnapshot, text: string): GameState {
  return removeRule(snap.room.state, text);
}

export function kongenDrawState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'kongen') throw new Error('Ingen kongens bæger-runde');
  return { ...st, game: drawKongen(g) };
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
        await setState(c, drawNext(s.room.state, getRoomCards(), eligible(s.players)));
      }),
    next: () => void run((s, c) => setState(c, nextState(s))),
    imposterRound: () => void run((s, c) => setState(c, { ...startImposter(s.room.state, eligible(s.players)), lastAutoCard: cardCount(s.room.state) + 1 })),
    showResult: () => void run((s, c) => setState(c, resultState(s))),
    startVoting: () =>
      void run((s, c) => {
        const im = s.room.state.imposter;
        if (!im) return;
        return setState(c, { ...s.room.state, imposter: { ...im, revealed: false, voting: true } });
      }),
    playGame: (kind: GameKind) => void run((s, c) => setState(c, { ...startGame(s.room.state, kind, eligible(s.players)), lastAutoCard: cardCount(s.room.state) + 1 })),
    backToCards: () => void run((s, c) => setState(c, backToCardsState(s))),
    sandhedSkip: () => void run((s, c) => setState(c, sandhedSkipState(s))),
    kongenDraw: () => void run((s, c) => setState(c, kongenDrawState(s))),
    rodsortNext: () => void run((s, c) => setState(c, rodsortNextState(s))),
    rodsortSkip: () => void run((s, c) => setState(c, rodsortNextState(s))),
    rodsortContinue: () => void run((s, c) => setState(c, rodsortContinueState(s))),
    forsaetGaet: () => void run((s, c) => setState(c, forsaetGaetState(s))),
    forsaetReveal: () => void run((s, c) => setState(c, forsaetRevealState(s))),
    forsaetNext: () => void run((s, c) => setState(c, forsaetNextState(s))),
    quizReveal: () => void run((s, c) => setState(c, quizRevealState(s))),
    quizNext: () => void run((s, c) => setState(c, quizNextState(s))),
    tosandhederReveal: () => void run((s, c) => setState(c, tosandhederRevealState(s))),
    tosandhederNext: () => void run((s, c) => setState(c, tosandhederNextState(s))),
    flipcupSkip: (team) => void run((s, c) => setState(c, flipcupSkipState(s, team))),
    flipcupRematch: () => void run((s, c) => setState(c, flipcupRematchState(s))),
    hvemvarReveal: () => void run((s, c) => setState(c, hvemvarRevealState(s))),
    drikhvisNext: () => void run((s, c) => setState(c, drikhvisNextState(s))),
    drikhvisPause: () => void run((s, c) => setState(c, drikhvisPauseState(s))),
    drikhvisAgain: () => void run((s, c) => setState(c, drikhvisAgainState(s))),
    setAutoSettings: (patch) =>
      void run(async (s, c) => {
        // Re-read so a quick second click builds on the first write even before its realtime echo.
        const fresh = await readState(c);
        const base = fresh ? { ...s, room: { ...s.room, state: fresh } } : s;
        await setState(c, autoSettingsState(base, patch));
      }),
    removeRule: (text) => void run((s, c) => setState(c, removeRuleState(s, text))),
    answer: async (value) => {
      const s = getSnap();
      if (!s) return false;
      try {
        await answer(getCode(), s.room.state.round, value);
        return true;
      } catch (e) {
        flash(errorMessage(e));
        return false;
      }
    },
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
