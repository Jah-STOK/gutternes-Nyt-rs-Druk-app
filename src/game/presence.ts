import type { Player } from './types';

/** Heartbeat while the app is visible. */
export const TOUCH_MS = 20_000;
/** Not seen for this long → shown dimmed ("væk") and left out of new selections. */
export const AWAY_MS = 60_000;
/** Host not seen for this long → others may take over. */
export const HOST_AWAY_MS = 30_000;
/** Not seen for this long → row is deleted (same interval as prune_players in the database). */
export const PRUNE_MS = 10 * 60_000;
/** The host calls prune_players this often. */
export const PRUNE_EVERY_MS = 60_000;

export interface PlayerRow {
  id: string;
  name: string;
  /** timestamptz from the database; missing/null for old clients. */
  last_seen?: string | null;
}

const seenMs = (r: PlayerRow): number | undefined => {
  const t = r.last_seen ? Date.parse(r.last_seen) : NaN;
  return Number.isNaN(t) ? undefined : t;
};

/** Newest last_seen in the room (server clock) – used as "now" so reader clock skew never matters. */
function reference(rows: PlayerRow[]): number | undefined {
  let ref: number | undefined;
  for (const r of rows) {
    const t = seenMs(r);
    if (t !== undefined && (ref === undefined || t > ref)) ref = t;
  }
  return ref;
}

/** Unknown last_seen (old client) counts as present. */
export function isAway(lastSeen: number | undefined, ref: number, limit = AWAY_MS): boolean {
  return lastSeen !== undefined && ref - lastSeen > limit;
}

/** Rows → players with `away` set (only when true), last_seen stripped so heartbeats don't change snapshots. */
export function markAway(rows: PlayerRow[]): Player[] {
  const ref = reference(rows);
  return rows.map((r) => {
    const t = seenMs(r);
    const away = ref !== undefined && isAway(t, ref);
    return away ? { id: r.id, name: r.name, away: true } : { id: r.id, name: r.name };
  });
}

/** Players for new selections / counts: everyone who isn't away (everybody if that would leave nobody). */
export function eligible(players: Player[]): Player[] {
  const here = players.filter((p) => !p.away);
  return here.length ? here : players;
}

/** Host's row exists but hasn't been seen for HOST_AWAY_MS (a missing row is handled by hostGone). */
export function hostIsAway(rows: PlayerRow[], hostId: string): boolean {
  const ref = reference(rows);
  const host = rows.find((r) => r.id === hostId);
  const t = host ? seenMs(host) : undefined;
  return ref !== undefined && isAway(t, ref, HOST_AWAY_MS);
}

/** Mirrors prune_players: gone for more than 10 minutes. */
export function shouldPrune(lastSeen: number | undefined, now: number): boolean {
  return lastSeen !== undefined && now - lastSeen > PRUNE_MS;
}
