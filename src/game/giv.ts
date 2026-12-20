import type { Player } from './types';
import { scaleSips, type DrinkLevel } from './sips';

type Rng = () => number;
export type Split = Record<string, number>;

/** "Del ud" amount: 2–6, scaled by the room's drink level (never above 10). */
export function rollGivSips(level: DrinkLevel, rng: Rng): number {
  return scaleSips(2 + Math.floor(rng() * 5), level);
}

/** Exactly `total` sips, every receiver another listed player, whole positive amounts (zeros are ignored). */
export function validSplit(split: Split, giverId: string, playerIds: string[], total: number): boolean {
  let sum = 0;
  for (const [id, n] of Object.entries(split)) {
    if (!Number.isInteger(n) || n < 0) return false;
    if (n === 0) continue;
    if (id === giverId || !playerIds.includes(id)) return false;
    sum += n;
  }
  return sum === total;
}

const short = (id: string) => id.slice(0, 8);

/** "e8f3a1b2:2,9c1d77aa:1" – 8-char id prefixes keep the answers row far below its 200-char limit. */
export function encodeSplit(split: Split): string {
  return Object.entries(split).filter(([, n]) => n > 0).map(([id, n]) => `${short(id)}:${n}`).join(',');
}

/** Answers row → split (null unless it is a valid split of `total` over the other players). */
export function parseSplit(value: string, players: Player[], giverId: string, total: number): Split | null {
  if (!/^[^:,]+:\d+(,[^:,]+:\d+)*$/.test(value)) return null;
  const split: Split = {};
  for (const part of value.split(',')) {
    const [sid, n] = part.split(':');
    const match = players.filter((p) => short(p.id) === sid);
    if (match.length !== 1) return null;
    split[match[0].id] = (split[match[0].id] ?? 0) + Number(n);
  }
  return validSplit(split, giverId, players.map((p) => p.id), total) ? split : null;
}

/** Host fallback: every sip goes to a random receiver. */
export function randomSplit(receiverIds: string[], total: number, rng: Rng): Split {
  const split: Split = {};
  if (!receiverIds.length) return split;
  for (let i = 0; i < total; i++) {
    const id = receiverIds[Math.min(receiverIds.length - 1, Math.floor(rng() * receiverIds.length))];
    split[id] = (split[id] ?? 0) + 1;
  }
  return split;
}

/** Receivers sorted by amount (desc), then by player order. */
export function splitList(split: Split, players: { id: string; name: string }[]): { id: string; name: string; sips: number }[] {
  return players
    .filter((p) => (split[p.id] ?? 0) > 0)
    .map((p) => ({ id: p.id, name: p.name, sips: split[p.id] }))
    .sort((a, b) => b.sips - a.sips);
}
