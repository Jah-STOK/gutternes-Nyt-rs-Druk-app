import type { GameState, Player } from './types';
import { isVoteCard } from './types';
import { eligible } from './presence';
import { hasNextTeller, isStatement } from './games/tosandheder';
import { kongenDone } from './games/kongen';
import { hasNextRodSort } from './games/rodsort';
import { cleanForsaet, MIN_WRITERS } from './games/forsaet';
import { isOption } from './games/quiz';
import { QUIZ } from './games/quizQuestions';

/** Host's fallback button needs a confirm during the first 15 s of a screen. */
export const FORCE_AFTER_MS = 15_000;

export interface ReadyRow {
  player_id: string;
  round: number;
}

interface Ans { player_id: string; round: number; value: string }
interface Vote { voter_id: string; round: number }

export type StepKind = 'next' | 'imposterVote' | 'quizNext' | 'forsaetNext' | 'tosNext' | 'back';
export type RevealKind = 'hvemvarReveal' | 'quizReveal' | 'tosReveal' | 'forsaetGaet' | 'forsaetReveal';

/** The chosen "Del ud" player gets this long before the host's random split needs a confirm. */
export const GIV_WAIT_MS = 45_000;

export function forceNeedsConfirm(shownAt: number, now: number, waitMs = FORCE_AFTER_MS): boolean {
  return now - shownAt < waitMs;
}

/** "Klar: x/y" for one round; away players neither count nor block. */
export function readyProgress(
  players: Player[],
  ready: ReadyRow[],
  round: number,
): { ready: number; total: number; all: boolean; text: string; missing: Player[] } {
  const here = eligible(players);
  const ids = new Set(ready.filter((r) => r.round === round).map((r) => r.player_id));
  const missing = here.filter((p) => !ids.has(p.id));
  const n = here.length - missing.length;
  return { ready: n, total: here.length, all: here.length > 0 && missing.length === 0, text: `Klar: ${n}/${here.length}`, missing };
}

/** A mini-game's last screen: nothing left but going on, so everybody gets a "Videre ✓" button back to the cards. */
export function isLastScreen(st: GameState, players: Player[]): boolean {
  if (st.phase !== 'game') return false;
  const g = st.game;
  switch (g?.kind) {
    case 'vandfald': return true;
    case 'quiz': return g.qIndex >= g.questionIds.length;
    case 'forsaet': return g.stage === 'svar' && g.index + 1 >= g.order.length;
    case 'tosandheder':
      return (g.stage === 'reveal' || !players.some((p) => p.id === g.order[g.idx])) && !hasNextTeller(g, eligible(players).map((p) => p.id));
    case 'kongen': return kongenDone(g);
    case 'rodsort': return g.guess !== undefined && g.current !== undefined && !hasNextRodSort(g, eligible(players));
    case 'flipcup':
    case 'drikhvis': return g.stage === 'done';
    default: return false;
  }
}

/**
 * Which host action a "Klar ✓" screen leads to (what the old host-only button did), or null when this screen
 * advances some other way (votes, answers, mini-games with their own flow).
 */
export function readyStep(st: GameState, players: Player[]): StepKind | null {
  if (st.phase === 'card') {
    const t = st.current?.card.type;
    if (t === 'giv') return st.current?.giv?.split ? 'next' : null;
    return !t || isVoteCard(t) || t === 'hvemvar' ? null : 'next';
  }
  if (st.phase === 'result') return st.imposter || st.current ? 'next' : null;
  if (st.phase === 'imposter') return st.imposter && !st.imposter.voting ? 'imposterVote' : null;
  if (st.phase !== 'game') return null;
  if (isLastScreen(st, players)) return 'back';
  const g = st.game;
  switch (g?.kind) {
    case 'sandhed': return g.choice && g.text ? 'back' : null;
    case 'quiz': return g.reveal && g.qIndex < g.questionIds.length ? 'quizNext' : null;
    case 'forsaet': return g.stage === 'svar' && g.index + 1 < g.order.length ? 'forsaetNext' : null;
    case 'tosandheder':
      return g.stage === 'reveal' && g.lie !== undefined && hasNextTeller(g, eligible(players).map((p) => p.id)) ? 'tosNext' : null;
    default: return null;
  }
}

/** Which reveal button the host has on this screen (regardless of who has answered), or null. */
export function revealTarget(st: GameState): RevealKind | null {
  if (st.phase === 'card') return st.current?.card.type === 'hvemvar' ? 'hvemvarReveal' : null;
  if (st.phase !== 'game') return null;
  const g = st.game;
  if (g?.kind === 'quiz') return !g.reveal && g.qIndex < g.questionIds.length && QUIZ[g.questionIds[g.qIndex]] ? 'quizReveal' : null;
  if (g?.kind === 'tosandheder') return g.stage === 'tell' ? 'tosReveal' : null;
  if (g?.kind === 'forsaet') return g.stage === 'skriv' ? 'forsaetGaet' : g.stage === 'gaet' ? 'forsaetReveal' : null;
  return null;
}

/** The host's reveal button fires by itself once every eligible player has answered/voted this round. */
export function revealStep(i: { state: GameState; players: Player[]; answers: Ans[]; votes: Vote[] }): RevealKind | null {
  const { state: st, answers, votes } = i;
  const here = eligible(i.players);
  const kind = revealTarget(st);
  if (!kind || !here.length) return null;
  const answered = (round: number, ok: (v: string) => boolean, who = here) =>
    who.every((p) => answers.some((a) => a.round === round && a.player_id === p.id && ok(a.value)));
  const g = st.game;
  switch (kind) {
    case 'hvemvarReveal': return answered(st.round, (v) => v.trim() !== '') ? kind : null;
    case 'quizReveal': return answered(st.round, isOption) ? kind : null;
    case 'tosReveal': {
      if (g?.kind !== 'tosandheder') return null;
      const tellerId = g.order[g.idx];
      const round = g.rounds[g.idx];
      if (!i.players.some((p) => p.id === tellerId)) return null;
      const lockedTeller = answers.some((a) => a.round === round && a.player_id === tellerId && isStatement(a.value));
      return lockedTeller && answered(round, isStatement, here.filter((p) => p.id !== tellerId)) ? kind : null;
    }
    case 'forsaetGaet': return here.length >= MIN_WRITERS && answered(st.round, (v) => cleanForsaet(v) !== '') ? kind : null;
    case 'forsaetReveal': return here.every((p) => votes.some((v) => v.round === st.round && v.voter_id === p.id)) ? kind : null;
  }
}
