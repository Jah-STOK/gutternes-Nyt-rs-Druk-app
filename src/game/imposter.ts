import type { GameState, ImposterRound, Player } from './types';
import { IMPOSTER_WORDS } from './words';

export type { ImposterRound };

type Rng = () => number;

export function imposterCount(n: number): number {
  if (n < 3) return 0;
  if (n <= 6) return 1;
  if (n <= 11) return 2;
  if (n <= 15) return 3;
  return 4;
}

export function shouldAutoImposter(round: number, n: number): boolean {
  return round > 0 && round % 10 === 0 && n >= 3;
}

export function startImposter(state: GameState, players: Player[], rng: Rng = Math.random): GameState {
  if (players.length < 3) throw new Error('Imposter kræver mindst 3 spillere');
  const cat = IMPOSTER_WORDS[Math.floor(rng() * IMPOSTER_WORDS.length)];
  const word = cat.words[Math.floor(rng() * cat.words.length)];
  const pool = players.map((p) => p.id);
  const imposterIds: string[] = [];
  for (let k = imposterCount(players.length); k > 0; k--) {
    const i = Math.floor(rng() * pool.length);
    imposterIds.push(pool.splice(i, 1)[0]);
  }
  return {
    ...state,
    phase: 'imposter',
    round: state.round + 1,
    current: undefined,
    result: undefined,
    game: undefined,
    imposter: { category: cat.category, word, imposterIds, revealed: false },
  };
}

export function roleFor(round: ImposterRound, playerId: string): { isImposter: boolean; text: string } {
  if (round.imposterIds.includes(playerId)) {
    return { isImposter: true, text: `Du er imposter! Kategori: ${round.category}` };
  }
  return { isImposter: false, text: round.word };
}

export function imposterOutcome(
  round: ImposterRound,
  votedOutIds: string[],
): 'impostere_drikker' | 'alle_andre_drikker' {
  return round.imposterIds.every((id) => votedOutIds.includes(id))
    ? 'impostere_drikker'
    : 'alle_andre_drikker';
}

export function topVoted(votes: { target_id: string }[], n: number): string[] {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v.target_id, (counts.get(v.target_id) ?? 0) + 1);
  return [...counts]
    .map(([id, c], order) => ({ id, c, order }))
    .sort((a, b) => b.c - a.c || a.order - b.order)
    .slice(0, n)
    .map((e) => e.id);
}
