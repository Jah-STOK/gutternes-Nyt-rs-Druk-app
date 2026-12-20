import type { Player } from '../types';
import type { VandfaldRound } from './types';

type Rng = () => number;

export function initVandfald(players: Player[], rng: Rng = Math.random): VandfaldRound {
  const starter = players[Math.floor(rng() * players.length)];
  return { kind: 'vandfald', starterId: starter.id, direction: rng() < 0.5 ? 'med' : 'mod' };
}
