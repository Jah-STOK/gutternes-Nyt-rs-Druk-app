import { cardCount, drawNext, removeRule, tally } from '../game/logic';
import { startImposter, topVoted } from '../game/imposter';
import { loadCustomCards } from '../net/cards';
import { answer, claimHost, endRoom, leaveRoom, readState, refreshRoom, serverNow, setReady, setState, setStateIf, vote } from '../net/room';
import { getPlayerId } from '../net/identity';
import { readyStep, revealStep, revealTarget, type RevealKind, type StepKind } from '../game/advance';
import type { RoomSnapshot } from '../net/room';
import type { AutoSettings, Card, GameState } from '../game/types';
import { decideAuto } from '../game/autoplay';
import { minPlayers, startGame } from '../game/games/framework';
import { forsaetWriters, startGaet } from '../game/games/forsaet';
import { isOption, nextQuiz } from '../game/games/quiz';
import { QUIZ } from '../game/games/quizQuestions';
import { hasNextTeller, nextTeller, revealTosandheder } from '../game/games/tosandheder';
import { finishFlipcup, rematchFlipcup, skipActive, winnerOf, type Team } from '../game/games/flipcup';
import { advanceDrikhvis, pauseDrikhvis, resumeDrikhvis } from '../game/games/drikhvis';
import { parseSplit, randomSplit } from '../game/giv';
import { hvemvarOutcome, parseHvemvar } from '../game/hvemvar';
import { drawKongen } from '../game/games/kongen';
import { continueRodSort, isGuess, nextRodSort, resolveRodSort } from '../game/games/rodsort';
import { initSandhed, resolveSandhed } from '../game/games/sandhed';
import type { GameKind } from '../game/games/types';
import { getRoomCards } from './game';
import { eligible } from '../game/presence';
import { errorMessage, flash } from './render';
import type { Actions } from './types';
import { answersFor, currentVotes, landings } from './viewModel';

/** Host-side state transition for "Vis resultat" (pure given a snapshot). */
export function resultState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const votes = currentVotes(snap);
  if (st.imposter) {
    // An imposter who left can't be voted out: the ones still here decide the round.
    const here = st.imposter.imposterIds.filter((id) => snap.players.some((p) => p.id === id));
    const imposterIds = here.length ? here : st.imposter.imposterIds;
    return {
      ...st,
      phase: 'result',
      imposter: { ...st.imposter, imposterIds, revealed: true },
      result: { loserIds: topVoted(votes, imposterIds.length) },
    };
  }
  return { ...st, phase: 'result', result: { loserIds: tally(votes) } };
}

/** Host: imposters have spoken → open the vote. New round, so the intro's "Klar" taps don't carry over to the result screen. */
export function imposterVoteState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const im = st.imposter;
  if (!im) throw new Error('Ingen imposter-runde');
  return { ...st, round: st.round + 1, imposter: { ...im, revealed: false, voting: true } };
}

export function nextState(snap: RoomSnapshot, cards: Card[] = getRoomCards(), rng: () => number = Math.random): GameState {
  const st = snap.room.state;
  const players = eligible(snap.players);
  // Random per draw (host settings), cooldown runs on the drawn-card counter (mini-games bump round internally).
  const c = cardCount(st) + 1;
  const pick = decideAuto(st, players.length, rng);
  if (pick?.type === 'imposter') return { ...startImposter(st, players, rng), cards: c, lastAutoCard: c };
  if (pick?.type === 'game') return { ...startGame(st, pick.kind, players, rng, serverNow()), cards: c, lastAutoCard: c, lastAutoGame: pick.kind };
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

/** Host: next/skip → a player who hasn't had a turn, stage farve; nobody left → back to the cards. New round number so old guesses don't count. */
export function rodsortNextState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'rodsort') throw new Error('Ingen rød/sort-runde');
  const next = nextRodSort(g, eligible(snap.players));
  return next ? { ...st, round: st.round + 1, game: next } : backToCardsState(snap);
}

/** Host: same player guesses again after a right guess (new round number). */
export function rodsortContinueState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'rodsort') throw new Error('Ingen rød/sort-runde');
  return { ...st, round: st.round + 1, game: continueRodSort(g) };
}

/** Host: "Gæt" – needs ≥3 writers (also those whose phone is away: their text is written). New round so the votes start clean; writeRound keeps the skriv answers. */
export function forsaetGaetState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'forsaet' || g.stage !== 'skriv') throw new Error('Ingen forsæt-runde');
  const writers = forsaetWriters(snap.answers, st.round, snap.players);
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
  // Away players count too: a teller who puts the phone down to talk has still locked the lie.
  const present = snap.players.map((p) => p.id);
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

/** Host: the chosen giver has sent a valid split → state with it locked in, else null. */
export function givResolveState(snap: RoomSnapshot): GameState | null {
  const st = snap.room.state;
  const giv = st.current?.giv;
  if (st.phase !== 'card' || !st.current || !giv || giv.split) return null;
  const a = answersFor(snap, st.round).find((x) => x.player_id === giv.playerId);
  const split = a && parseSplit(a.value, snap.players, giv.playerId, giv.sips);
  return split ? { ...st, current: { ...st.current, giv: { ...giv, split } } } : null;
}

/** Host fallback "Del tilfældigt": every sip to a random other player (never the giver). */
export function givRandomState(snap: RoomSnapshot, rng: () => number = Math.random): GameState {
  const st = snap.room.state;
  const giv = st.current?.giv;
  if (st.phase !== 'card' || !st.current || !giv) throw new Error('Ingen Del ud-runde');
  const others = snap.players.filter((p) => p.id !== giv.playerId);
  const pool = eligible(others).map((p) => p.id);
  return { ...st, current: { ...st.current, giv: { ...giv, split: randomSplit(pool, giv.sips, rng) } } };
}

/** Host: a team's finished → stage 'done' with the winner, else null. */
export function flipcupResolveState(snap: RoomSnapshot): GameState | null {
  const st = snap.room.state;
  const g = st.game;
  if (st.phase !== 'game' || g?.kind !== 'flipcup' || g.stage !== 'play') return null;
  const w = winnerOf(g, landings(snap, g.round));
  return w ? { ...st, game: finishFlipcup(g, w) } : null;
}

export function flipcupSkipState(snap: RoomSnapshot, team: Team): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'flipcup' || g.stage !== 'play') throw new Error('Ingen Flip the cup-runde');
  return { ...st, game: skipActive(g, team, landings(snap, g.round)) };
}

export function flipcupRematchState(snap: RoomSnapshot): GameState {
  const st = snap.room.state;
  if (st.game?.kind !== 'flipcup') throw new Error('Ingen Flip the cup-runde');
  if (eligible(snap.players).length < minPlayers('flipcup')) throw new Error(`Kræver mindst ${minPlayers('flipcup')} spillere`);
  return { ...st, round: st.round + 1, game: rematchFlipcup(eligible(snap.players), Math.random, st.round + 1) };
}

/**
 * Host: next "Drik hvis…" statement (auto timer and "Næste"). Every write bumps `round`, so a stale auto-advance
 * that lost a race against a button press is dropped by main's compare-and-set.
 */
export function drikhvisNextState(snap: RoomSnapshot, now: number = serverNow()): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'drikhvis' || g.stage !== 'play') throw new Error('Ingen Drik hvis-runde');
  return { ...st, round: st.round + 1, game: advanceDrikhvis(g, now) };
}

export function drikhvisPauseState(snap: RoomSnapshot, now: number = serverNow()): GameState {
  const st = snap.room.state;
  const g = st.game;
  if (g?.kind !== 'drikhvis' || g.stage !== 'play') throw new Error('Ingen Drik hvis-runde');
  return { ...st, round: st.round + 1, game: g.paused ? resumeDrikhvis(g, now) : pauseDrikhvis(g, now) };
}

/** Host "Én runde til": 10 fresh statements (none already used in this room while the pool lasts). */
export function drikhvisAgainState(snap: RoomSnapshot, rng: () => number = Math.random, now: number = serverNow()): GameState {
  const st = snap.room.state;
  if (st.game?.kind !== 'drikhvis') throw new Error('Ingen Drik hvis-runde');
  return startGame(st, 'drikhvis', eligible(snap.players), rng, now);
}

/** "Tilbage til kort": always a plain card (never an auto event) and the cooldown restarts from here. */
export function backToCardsState(snap: RoomSnapshot, cards: Card[] = getRoomCards(), rng: () => number = Math.random): GameState {
  const next = drawNext(snap.room.state, cards, eligible(snap.players), rng);
  return { ...next, lastAutoCard: cardCount(next) };
}

/**
 * Settings the host just tapped, shown at once while the write travels to the database. A key is dropped as soon as
 * the room state carries the same value (or the write failed), so the switch never waits for the round trip.
 */
let optimistic: AutoSettings = {};
export function withOptimisticSettings(snap: RoomSnapshot): RoomSnapshot {
  const cur = snap.room.state.settings ?? {};
  const keys = Object.keys(optimistic) as (keyof AutoSettings)[];
  if (!keys.length) return snap;
  for (const k of keys) if (JSON.stringify(cur[k]) === JSON.stringify(optimistic[k])) delete optimistic[k];
  if (!Object.keys(optimistic).length) return snap;
  return { ...snap, room: { ...snap.room, state: { ...snap.room.state, settings: { ...cur, ...optimistic } } } };
}
export function clearOptimisticSettings(): void {
  optimistic = {};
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

/** The state a finished "Klar ✓" screen leads to (same as the old host button). */
export function stepState(snap: RoomSnapshot, kind: StepKind): GameState {
  switch (kind) {
    case 'next': return nextState(snap);
    case 'imposterVote': return imposterVoteState(snap);
    case 'quizNext': return quizNextState(snap);
    case 'forsaetNext': return forsaetNextState(snap);
    case 'tosNext': return tosandhederNextState(snap);
    case 'back': return backToCardsState(snap);
  }
}

export function revealState(snap: RoomSnapshot, kind: RevealKind): GameState {
  switch (kind) {
    case 'hvemvarReveal': return hvemvarRevealState(snap);
    case 'quizReveal': return quizRevealState(snap);
    case 'tosReveal': return tosandhederRevealState(snap);
    case 'forsaetGaet': return forsaetGaetState(snap);
    case 'forsaetReveal': return forsaetRevealState(snap);
  }
}

/** Host auto-advance: everybody ready → [key, next state]; null while someone is missing / on other screens. */
export function autoStep(snap: RoomSnapshot, ready: { all: boolean }): { key: string; next: () => GameState } | null {
  const st = snap.room.state;
  const kind = readyStep(st, snap.players);
  if (!kind || !ready.all) return null;
  return { key: `${st.round}:${st.phase}:${kind}`, next: () => stepState(snap, kind) };
}

/** Host auto-reveal: everybody answered → [key, next state]. */
export function autoReveal(snap: RoomSnapshot): { key: string; next: () => GameState } | null {
  const st = snap.room.state;
  const kind = revealStep({ state: st, players: snap.players, answers: snap.answers, votes: snap.votes });
  if (!kind) return null;
  return { key: `${st.round}:${st.phase}:${kind}`, next: () => revealState(snap, kind) };
}

/** Same screen, nothing drawn, answered or revealed in between (both states come from the database, so key order is equal). */
function sameScreen(a: GameState, b: GameState): boolean {
  const pick = (s: GameState) => JSON.stringify([s.round, s.phase, s.current, s.game, s.imposter]);
  return pick(a) === pick(b);
}

/** Time between the 'ended' state and the room delete, so every phone sees the end screen first. */
export const END_DELAY_MS = 3000;

/** Games where one tap is the whole answer, so it can be shown before the database has replied. */
const ONE_TAP: GameKind[] = ['quiz', 'rodsort', 'sandhed', 'tosandheder'];

export function makeActions(
  getCode: () => string,
  getSnap: () => RoomSnapshot | null,
  patchVotes: (target: string | null, round: number) => void,
  onLeave: () => void,
  setBusy: (b: boolean) => void = () => undefined,
  onOurCards: () => void = () => undefined,
  patchReady: (on: boolean, round: number) => void = () => undefined,
  onEnded: (code: string) => void = () => undefined,
  patchAnswer: (value: string | null, round: number) => void = () => undefined,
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
  /** Shows my own tap at once instead of after the round trip; takes it back if the write failed and no newer tap came. */
  const taps = { vote: 0, answer: 0 };
  const instant = async (what: keyof typeof taps, value: string, before: string | null, show: (v: string | null) => void, write: () => Promise<void>) => {
    const tap = ++taps[what];
    show(value);
    try {
      await write();
    } catch (e) {
      if (tap === taps[what]) show(before);
      throw e;
    }
    if (tap === taps[what]) show(value); // a snapshot from before the write may have arrived meanwhile
  };
  /** Numbers the taps on "Klar", so a slow reply never overrules a newer tap. */
  let readyTap = 0;
  type SettingsPatch = Parameters<Actions['setAutoSettings']>[0];
  const settingsQueue: SettingsPatch[] = [];
  let settingsRunning = false;
  const flushSettings = async () => {
    if (settingsRunning) return;
    settingsRunning = true;
    try {
      while (settingsQueue.length) {
        const batch = settingsQueue.splice(0);
        const s = getSnap();
        if (!s) break;
        const c = getCode();
        try {
          // Re-read so this builds on earlier writes even before their realtime echo. If the game moved on between
          // the read and the write, apply the patch on top of the new state and try again.
          for (let attempt = 0; attempt < 4; attempt++) {
            const fresh = await readState(c);
            let base: RoomSnapshot = fresh ? { ...s, room: { ...s.room, state: fresh } } : s;
            const was = base.room.state;
            for (const p of batch) base = { ...base, room: { ...base.room, state: autoSettingsState(base, p) } };
            if (await setStateIf(c, base.room.state, { round: was.round, phase: was.phase, seq: was.seq })) break;
            if (attempt === 3) optimistic = {};
          }
        } catch (e) {
          optimistic = {};
          flash(errorMessage(e));
        }
      }
    } finally {
      settingsRunning = false;
    }
  };
  /**
   * Every host button. The write only lands if the room is still as this phone saw it, so a double tap or a late
   * press never undoes what came first. If only something else changed (a setting, a removed rule), the same screen is
   * still up: work it out again on the newest state, so the tap is not lost. `still` decides what counts as that.
   */
  const casWrite = async (c: string, s: RoomSnapshot, compute: (s: RoomSnapshot) => GameState | null, still = (fresh: GameState) => sameScreen(s.room.state, fresh)) => {
    let cur = s;
    for (let attempt = 0; attempt < 3; attempt++) {
      const st = cur.room.state;
      const next = compute(cur);
      if (!next || (await setStateIf(c, next, { round: st.round, phase: st.phase, seq: st.seq }))) return;
      const fresh = await readState(c);
      if (!fresh || !still(fresh)) break;
      cur = { ...s, room: { ...s.room, state: fresh } };
    }
    refreshRoom();
  };
  const hostWrite = (compute: (s: RoomSnapshot) => GameState | null) => void run((s, c) => casWrite(c, s, compute));
  /** A game picked by hand means the same on any card, so it still starts if the card changed in the same moment. */
  const pickWrite = (compute: (s: RoomSnapshot) => GameState | null) =>
    void run((s, c) => casWrite(c, s, compute, (f) => f.phase === 'card' || f.phase === 'result' || sameScreen(s.room.state, f)));
  return {
    start: () =>
      void run(async (s, c) => {
        await loadCustomCards();
        await casWrite(c, s, (x) => drawNext(x.room.state, getRoomCards(), eligible(x.players)));
      }),
    next: () => hostWrite((s) => nextState(s)),
    imposterRound: () => pickWrite((s) => ({ ...startImposter(s.room.state, eligible(s.players)), lastAutoCard: cardCount(s.room.state) + 1 })),
    showResult: () => hostWrite((s) => resultState(s)),
    startVoting: () => hostWrite((s) => imposterVoteState(s)),
    playGame: (kind: GameKind) => pickWrite((s) => ({ ...startGame(s.room.state, kind, eligible(s.players), Math.random, serverNow()), lastAutoCard: cardCount(s.room.state) + 1 })),
    backToCards: () => hostWrite((s) => backToCardsState(s)),
    sandhedSkip: () => hostWrite((s) => sandhedSkipState(s)),
    kongenDraw: () => hostWrite((s) => kongenDrawState(s)),
    rodsortNext: () => hostWrite((s) => rodsortNextState(s)),
    rodsortSkip: () => hostWrite((s) => rodsortNextState(s)),
    rodsortContinue: () => hostWrite((s) => rodsortContinueState(s)),
    forsaetGaet: () => hostWrite((s) => forsaetGaetState(s)),
    forsaetReveal: () => hostWrite((s) => forsaetRevealState(s)),
    forsaetNext: () => hostWrite((s) => forsaetNextState(s)),
    quizReveal: () => hostWrite((s) => quizRevealState(s)),
    quizNext: () => hostWrite((s) => quizNextState(s)),
    tosandhederReveal: () => hostWrite((s) => tosandhederRevealState(s)),
    tosandhederNext: () => hostWrite((s) => tosandhederNextState(s)),
    flipcupSkip: (team) => hostWrite((s) => flipcupSkipState(s, team)),
    flipcupRematch: () => hostWrite((s) => flipcupRematchState(s)),
    givRandom: () => hostWrite((s) => (s.room.state.current?.giv?.split ? null : givRandomState(s))),
    hvemvarReveal: () => hostWrite((s) => hvemvarRevealState(s)),
    drikhvisNext: () => hostWrite((s) => drikhvisNextState(s)),
    drikhvisPause: () => hostWrite((s) => drikhvisPauseState(s)),
    drikhvisAgain: () => hostWrite((s) => drikhvisAgainState(s)),
    setAutoSettings: (patch) => {
      // Shown at once (see withOptimisticSettings); queued, not dropped by the busy guard, so quick taps all land in order.
      const s = getSnap();
      if (s) {
        const merged = withOptimisticSettings(s).room.state.settings;
        optimistic = { ...optimistic, ...(typeof patch === 'function' ? patch(merged) : patch) };
      }
      settingsQueue.push(patch);
      void flushSettings();
    },
    removeRule: (text) => hostWrite((s) => removeRuleState(s, text)),
    answer: async (value) => {
      const s = getSnap();
      if (!s) return false;
      const { round, game } = s.room.state;
      const c = getCode();
      try {
        if (game && ONE_TAP.includes(game.kind)) {
          const me = getPlayerId();
          const before = s.answers.find((a) => a.player_id === me && a.round === round)?.value ?? null;
          await instant('answer', value, before, (v) => patchAnswer(v, round), () => answer(c, round, value));
        } else await answer(c, round, value);
        return true;
      } catch (e) {
        flash(errorMessage(e));
        return false;
      }
    },
    vote: (target) =>
      void free(async (s, c) => {
        const { round } = s.room.state;
        const me = getPlayerId();
        const before = s.votes.find((v) => v.voter_id === me && v.round === round)?.target_id ?? null;
        await instant('vote', target, before, (v) => patchVotes(v, round), () => vote(c, round, target));
      }),
    ourCards: onOurCards,
    setReady: (on) =>
      void free(async (s, c) => {
        const { round } = s.room.state;
        // Show it at once; on a slow connection people otherwise tap again and undo it.
        const tap = ++readyTap;
        patchReady(on, round);
        try {
          await setReady(c, round, on);
        } catch (e) {
          if (tap === readyTap) patchReady(!on, round);
          throw e;
        }
        if (tap === readyTap) patchReady(on, round); // a snapshot from before the write may have arrived meanwhile
      }),
    advanceNow: () => hostWrite((s) => { const k = readyStep(s.room.state, s.players); return k ? stepState(s, k) : null; }),
    revealNow: () => hostWrite((s) => { const k = revealTarget(s.room.state); return k ? revealState(s, k) : null; }),
    endGame: () => {
      if (!confirm('Spillet slettes for alle – sikker?')) return;
      void run(async (s, c) => {
        // 1) tell everybody; 2) give their phones a moment to show the end screen; 3) delete the room.
        await setState(c, { ...s.room.state, phase: 'ended', round: s.room.state.round + 1 });
        await new Promise((r) => setTimeout(r, END_DELAY_MS));
        let ok = await endRoom(c).catch(() => false);
        if (!ok) {
          // An in-flight auto-write may have overwritten 'ended': write it again and retry once.
          const cur = await readState(c).catch(() => null);
          if (cur && cur.phase !== 'ended') await setState(c, { ...cur, phase: 'ended', round: cur.round + 1 });
          await new Promise((r) => setTimeout(r, 1000));
          ok = await endRoom(c).catch(() => false);
        }
        onEnded(c);
      });
    },
    claimHost: () => void free(async (s, c) => { await claimHost(c, s.room.host_id); }),
    leave: () => {
      if (!confirm('Vil du forlade spillet?')) return;
      void free(async (_s, c) => {
        await leaveRoom(c).catch(() => undefined);
        onLeave();
      });
    },
  };
}
