import type { Player } from './types';

/** Heartbeat while the app is visible. */
export const TOUCH_MS = 20_000;
/** Not seen for this long → shown dimmed ("væk") and left out of new selections. */
export const AWAY_MS = 60_000;
/** Host not seen for this long → others may take over. */
export const HOST_AWAY_MS = 30_000;
/** Closing flag older than this → row deleted by prune_players. */
export const CLOSING_MS = 20_000;
/** Not seen for this long → row is deleted (same interval as prune_players in the database). */
export const PRUNE_MS = 10 * 60_000;
/** The host calls prune_players this often. */
export const PRUNE_EVERY_MS = 20_000;

export interface PlayerRow {
  id: string;
  name: string;
  /** timestamptz from the database; missing/null for old clients. */
  last_seen?: string | null;
  /** Set by pagehide, cleared by the next heartbeat. */
  closing_at?: string | null;
}

const seenMs = (r: PlayerRow): number | undefined => {
  const t = r.last_seen ? Date.parse(r.last_seen) : NaN;
  return Number.isNaN(t) ? undefined : t;
};

/** Unknown last_seen (old client) counts as present. */
export function isAway(lastSeen: number | undefined, ref: number, limit = AWAY_MS): boolean {
  return lastSeen !== undefined && ref - lastSeen > limit;
}

/** Rows → players with `away` set (only when true), last_seen stripped so heartbeats don't change snapshots. `now` = server-adjusted clock. */
export function markAway(rows: PlayerRow[], now: number): Player[] {
  return rows.map((r) => {
    const away = isAway(seenMs(r), now);
    const p: Player = { id: r.id, name: r.name };
    if (away) p.away = true;
    if (r.closing_at) p.closing = true;
    return p;
  });
}

/** Server clock minus local clock, from a round trip (t0/t1 = local send/receive) and the server's `now()`. */
export function computeOffset(t0: number, t1: number, serverNow: unknown): number | undefined {
  const t = typeof serverNow === 'string' ? Date.parse(serverNow) : NaN;
  return Number.isNaN(t) ? undefined : t - (t0 + t1) / 2;
}

/** Players for new selections / counts: everyone who isn't away (everybody if that would leave nobody). */
export function eligible(players: Player[]): Player[] {
  const here = players.filter((p) => !p.away);
  return here.length ? here : players;
}

/** Host's row exists but hasn't been seen for HOST_AWAY_MS (a missing row is handled by hostGone). */
export function hostIsAway(rows: PlayerRow[], hostId: string, now: number): boolean {
  const host = rows.find((r) => r.id === hostId);
  return !!host && isAway(seenMs(host), now, HOST_AWAY_MS);
}

/** After waking/loading, everybody counts as present for this long (our own view of last_seen may be stale). */
export const GRACE_MS = 25_000;
/** hostAway must hold this long on this phone before the banner shows. */
export const HOST_HOLD_MS = 10_000;

export interface SettleState {
  graceUntil: number;
  hostAwaySince: number | null;
}

/** Applies grace + hold to a raw snapshot's away flags. Pure; caller keeps `state`. */
export function settlePresence(
  players: Player[],
  hostAway: boolean,
  state: SettleState,
  now: number,
): { players: Player[]; hostAway: boolean; state: SettleState } {
  if (now < state.graceUntil) {
    return { players: players.map(({ away: _a, ...p }) => p), hostAway: false, state: { ...state, hostAwaySince: null } };
  }
  const since = hostAway ? (state.hostAwaySince ?? now) : null;
  return {
    players,
    hostAway: since !== null && now - since >= HOST_HOLD_MS,
    state: { ...state, hostAwaySince: since },
  };
}

/** The host has been gone this long on this phone → the next in line takes over by itself. */
export const AUTO_CLAIM_MS = 12_000;

/** Who takes over from a gone host: the earliest joined player who is here (`players` is in join order). */
export function claimCandidate(players: Player[], hostId: string): string | undefined {
  return players.find((p) => p.id !== hostId && !p.away && !p.closing)?.id;
}

/**
 * One tick of the automatic takeover. `since` is the previous result, `awaySince` when this phone first saw the
 * host as away (if known). `claim` is true once the host has been gone for AUTO_CLAIM_MS without a break.
 */
export function takeoverStep(since: number | null, gone: boolean, awaySince: number | null, now: number): { since: number | null; claim: boolean } {
  if (!gone) return { since: null, claim: false };
  const from = since ?? awaySince ?? now;
  return { since: from, claim: now - from >= AUTO_CLAIM_MS };
}

/** Mirrors prune_players: gone for more than 10 minutes. */
export function shouldPrune(lastSeen: number | undefined, now: number): boolean {
  return lastSeen !== undefined && now - lastSeen > PRUNE_MS;
}
