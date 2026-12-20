import type { Player } from '../types';
import { KONSEKVENS, SANDHED } from './content';
import type { SandhedRound } from './types';

type Rng = () => number;

export function initSandhed(players: Player[], rng: Rng = Math.random, exclude?: string): SandhedRound {
  const pool = players.filter((p) => p.id !== exclude);
  const from = pool.length ? pool : players;
  return { kind: 'sandhed', playerId: from[Math.floor(rng() * from.length)].id };
}

/** Chosen player picked sandhed/konsekvens: host fills in a random text. */
export function resolveSandhed(
  round: SandhedRound,
  choice: 'sandhed' | 'konsekvens',
  players: Player[],
  rng: Rng = Math.random,
): SandhedRound {
  const list = choice === 'sandhed' ? SANDHED : KONSEKVENS;
  let text = list[Math.floor(rng() * list.length)];
  const others = players.filter((p) => p.id !== round.playerId);
  const other = others[Math.floor(rng() * others.length)];
  text = text.split('{spiller}').join(other ? other.name : 'en af de andre');
  return { ...round, choice, text };
}
