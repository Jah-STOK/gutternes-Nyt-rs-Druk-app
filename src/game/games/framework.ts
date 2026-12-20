import type { GameState, Player } from '../types';
import { shouldAutoImposter } from '../imposter';
import { initFlipcup } from './flipcup';
import { initForsaet } from './forsaet';
import { initKongen } from './kongen';
import { initRodSort } from './rodsort';
import { initQuiz } from './quiz';
import { initSandhed } from './sandhed';
import type { GameKind } from './types';
import { initTosandheder } from './tosandheder';
import { initVandfald } from './vandfald';

type Rng = () => number;

export const ALL_KINDS: GameKind[] = ['vandfald', 'kongen', 'rodsort', 'sandhed', 'forsaet', 'quiz', 'tosandheder', 'flipcup'];
/** Kinds with working logic and screens. Later tasks extend this list. */
export const IMPLEMENTED: GameKind[] = ['vandfald', 'kongen', 'rodsort', 'sandhed', 'forsaet', 'quiz', 'tosandheder', 'flipcup'];

const MIN: Record<GameKind, number> = { vandfald: 2, kongen: 2, rodsort: 2, sandhed: 2, forsaet: 3, quiz: 2, tosandheder: 3, flipcup: 4 };
const LABEL: Record<GameKind, string> = {
  vandfald: 'Vandfald',
  kongen: 'Kongens bæger',
  rodsort: 'Rød eller sort',
  sandhed: 'Sandhed eller konsekvens',
  forsaet: 'Nytårsforsæt',
  quiz: 'Nytårsquiz',
  tosandheder: 'To sandheder og en løgn',
  flipcup: 'Flip the cup',
};

export function minPlayers(kind: GameKind): number {
  return MIN[kind];
}

export function gameLabel(kind: GameKind): string {
  return LABEL[kind];
}

export function isImplemented(kind: GameKind): boolean {
  return IMPLEMENTED.includes(kind);
}

/** Why a game cannot be started now, or null when it can. */
export function gameBlockReason(kind: GameKind, n: number): string | null {
  if (!isImplemented(kind)) return 'Kommer snart';
  if (n < MIN[kind]) return `Kræver mindst ${MIN[kind]} spillere`;
  return null;
}

export function shouldAutoGame(round: number, n: number): boolean {
  return round > 0 && round % 7 === 0 && !shouldAutoImposter(round, n) && n >= 2;
}

export function randomKind(n: number, rng: Rng = Math.random): GameKind {
  const ok = IMPLEMENTED.filter((k) => n >= MIN[k]);
  return ok[Math.floor(rng() * ok.length)];
}

export function startGame(state: GameState, kind: GameKind, players: Player[], rng: Rng = Math.random): GameState {
  if (!isImplemented(kind)) throw new Error('Ikke klar endnu');
  if (players.length < MIN[kind]) throw new Error(`${gameLabel(kind)} kræver mindst ${MIN[kind]} spillere`);
  const game =
    kind === 'vandfald' ? initVandfald(players, rng)
    : kind === 'kongen' ? initKongen(rng)
    : kind === 'rodsort' ? initRodSort(players, rng)
    : kind === 'forsaet' ? initForsaet()
    : kind === 'tosandheder' ? initTosandheder(players, rng, state.round + 1)
    : kind === 'flipcup' ? initFlipcup(players, rng, state.round + 1)
    : kind === 'quiz' ? initQuiz(rng, state.round + 1)
    : initSandhed(players, rng);
  return { ...state, phase: 'game', round: state.round + 1, current: undefined, result: undefined, imposter: undefined, game };
}
