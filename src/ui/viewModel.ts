import type { AnswerRow, RoomSnapshot, VoteRow } from '../net/room';
import type { CardType } from '../game/types';
import { eligible } from '../game/presence';
import type { GameRound } from '../game/games/types';
import { imposterOutcome, topVoted } from '../game/imposter';

export function isHost(snap: RoomSnapshot, playerId: string): boolean {
  return snap.room.host_id === playerId;
}

/** Host's row is gone (left / pruned) or they haven't been seen for 30 s: somebody must take over. */
export function hostGone(snap: RoomSnapshot): boolean {
  return !snap.players.some((p) => p.id === snap.room.host_id) || !!snap.hostAway;
}

/** Line under a mini-game for guests with nothing to tap. Null: the screen already says what happens (choice sent). */
export function hostWaitText(g: GameRound, me: string, sent: boolean): string | null {
  const myTurn = (g.kind === 'sandhed' && !g.text || g.kind === 'rodsort' && g.guess === undefined) && g.playerId === me;
  return !myTurn ? 'Venter på værten…' : sent ? null : 'De andre venter på dig';
}

export function canStart(playerCount: number): boolean {
  return playerCount >= 2;
}

export function canImposter(playerCount: number): boolean {
  return playerCount >= 3;
}

/** Votes cast in the current round by players that are still in the room. */
export function currentVotes(snap: RoomSnapshot): VoteRow[] {
  const ids = new Set(snap.players.map((p) => p.id));
  return snap.votes.filter((v) => v.round === snap.room.state.round && ids.has(v.voter_id));
}

export function voteProgress(snap: RoomSnapshot): { voted: number; total: number; text: string; all: boolean } {
  const here = new Set(eligible(snap.players).map((p) => p.id));
  const voted = new Set(currentVotes(snap).map((v) => v.voter_id).filter((id) => here.has(id))).size;
  const total = here.size;
  return { voted, total, text: `${voted}/${total} har stemt`, all: total > 0 && voted >= total };
}

export function myVote(snap: RoomSnapshot, playerId: string): string | undefined {
  return currentVotes(snap).find((v) => v.voter_id === playerId)?.target_id;
}

export function namesOf(snap: RoomSnapshot, ids: string[]): string[] {
  return ids.flatMap((id) => snap.players.find((p) => p.id === id)?.name ?? []);
}

/** "A", "A og B", "A, B og C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} og ${names[names.length - 1]}`;
}

export function resultText(names: string[], loserCount = names.length): string {
  if (names.length >= 4) return `Uafgjort – ${names.length} spillere drikker 🍻`;
  if (names.length) return `${joinNames(names)} drikker! 🍻`;
  return loserCount > 0 ? 'Ingen drikker denne gang 🍻' : 'Ingen stemte – ingen drikker 🍻';
}

export const TYPE_LABELS: Record<CardType, string> = {
  mest: 'Mest tilbøjelig',
  hvem: 'Hvem i dette rum…?',
  udfordring: 'Udfordring',
  aldrig: 'Jeg har aldrig',
  regel: 'Regel',
  drikhvis: 'Drik hvis…',
  spiller: 'Spiller',
  hvemvar: 'Hvem var det?',
  giv: 'Del ud',
};

export interface ImposterView {
  imposterNames: string[];
  word: string;
  category: string;
  votedOutNames: string[];
  outcome: 'impostere_drikker' | 'alle_andre_drikker';
  headline: string;
}

/** Result of an imposter round, or null when the state has no imposter round. */
export function imposterView(snap: RoomSnapshot): ImposterView | null {
  const round = snap.room.state.imposter;
  if (!round) return null;
  const votedOut = snap.room.state.result?.loserIds ?? topVoted(currentVotes(snap), round.imposterIds.length);
  const outcome = imposterOutcome(round, votedOut);
  return {
    imposterNames: namesOf(snap, round.imposterIds),
    word: round.word,
    category: round.category,
    votedOutNames: namesOf(snap, votedOut),
    outcome,
    headline: outcome === 'impostere_drikker' ? (round.imposterIds.length > 1 ? 'Imposterne drikker!' : 'Imposteren drikker!') : 'Alle andre drikker!',
  };
}

/** Flip the cup landings of a round. Everybody's count, also from players who have left since: the cup did land. */
export function landings(snap: RoomSnapshot, round: number): AnswerRow[] {
  return snap.answers.filter((a) => a.round === round);
}

/** Answers for one round from players still in the room. */
export function answersFor(snap: RoomSnapshot, round: number): AnswerRow[] {
  const ids = new Set(snap.players.map((p) => p.id));
  return snap.answers.filter((a) => a.round === round && ids.has(a.player_id));
}
