import type { Card, GameState, Player } from '../game/types';
import { DEFAULT_CARDS } from '../game/cards';
import { newGame } from '../game/logic';
import { APP_VERSION } from '../config';
import { SUPABASE_URL, SUPABASE_KEY } from '../config';
import type { ReadyRow } from '../game/advance';
import { computeOffset, hostIsAway, markAway, type PlayerRow } from '../game/presence';
import { getClient } from './supabase';
import { getPlayerId, getLastRoom, setLastRoom, clearLastRoom, markRoomClosed } from './identity';

export { getLastRoom };

export const MAX_PLAYERS = 20;
const ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ';

export interface VoteRow {
  voter_id: string;
  target_id: string;
  round: number;
}

export interface AnswerRow {
  player_id: string;
  round: number;
  value: string;
}

export interface RoomSnapshot {
  room: { host_id: string; state: GameState };
  /** Everybody in the room; `away` marks players not seen for a minute (see game/presence). */
  players: Player[];
  /** Host's row exists but they haven't been seen for 30 s. */
  hostAway?: boolean;
  votes: VoteRow[];
  answers: AnswerRow[];
  /** "Klar ✓" taps (table `ready`; missing until migration 009 is applied). */
  ready?: ReadyRow[];
}

export function makeRoomCode(rng: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  return s;
}

function normCode(code: string): string {
  return code.trim().toUpperCase();
}

function fail(error: { message?: string } | null): void {
  if (error) throw new Error(error.message ?? 'Netværksfejl');
}

export async function createRoom(
  name: string,
  cards: Card[] = DEFAULT_CARDS,
): Promise<{ code: string }> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Skriv dit navn');
  const db = getClient();
  const hostId = getPlayerId();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    const { error } = await db
      .from('rooms')
      .insert({ code, host_id: hostId, state: { ...newGame(cards), v: APP_VERSION } });
    if (error) {
      if ((error as { code?: string }).code === '23505') continue;
      throw new Error(error.message);
    }
    await joinRoom(code, trimmed);
    return { code };
  }
  throw new Error('Kunne ikke oprette rum, prøv igen');
}

export async function joinRoom(code: string, name: string): Promise<void> {
  const c = normCode(code);
  const n = name.trim();
  if (!n) throw new Error('Skriv dit navn');
  const db = getClient();
  const id = getPlayerId();

  const { data: room, error: re } = await db
    .from('rooms')
    .select('code')
    .eq('code', c)
    .maybeSingle();
  fail(re);
  if (!room) throw new Error('Rummet findes ikke');

  const { data: players, error: pe } = await db
    .from('players')
    .select('id,name')
    .eq('room_code', c);
  fail(pe);
  const others = ((players ?? []) as Player[]).filter((p) => p.id !== id);
  if (others.some((p) => p.name === n)) throw new Error('Navnet er taget');
  if (others.length >= MAX_PLAYERS) throw new Error(`Rummet er fuldt (max ${MAX_PLAYERS})`);

  const { error } = await db.from('players').upsert({ id, room_code: c, name: n });
  if (error) {
    if ((error as { code?: string }).code === '23505') throw new Error('Navnet er taget');
    throw new Error(error.message);
  }
  setLastRoom(c);
  void touchPlayer();
}

/** Heartbeat (fire and forget; also works before migration 007 is applied – the error is ignored). */
/** Server clock minus local clock in ms (0 until a heartbeat returned the server time; void RPC → stays 0). */
let serverOffset = 0;
export const serverNow = (): number => Date.now() + serverOffset;

export async function touchPlayer(): Promise<void> {
  try {
    const t0 = Date.now();
    const r = await getClient().rpc('touch_player', { p_id: getPlayerId() });
    const off = computeOffset(t0, Date.now(), r?.data);
    if (off !== undefined) serverOffset = off;
  } catch {
    /* offline: next beat retries */
  }
}

/** Host housekeeping: delete players not seen for 10 minutes (realtime DELETE then updates everyone). */
export async function prunePlayers(code: string): Promise<void> {
  try {
    await getClient().rpc('prune_players', { p_code: normCode(code) });
  } catch {
    /* ignore */
  }
}

/**
 * Real close (pagehide, not bfcache): flag my row as closing (keepalive survives the unload). The row stays – a reload
 * also fires pagehide – and the next heartbeat clears the flag; otherwise the host's prune removes it after 20 s.
 */
export function markClosing(code: string): void {
  try {
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/mark_closing`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: getPlayerId() }),
    }).catch(() => undefined);
  } catch {
    /* ignore */
  }
  markRoomClosed(normCode(code));
}

/** Answers older than this many rounds are not needed (forsæt reads writeRound, ≤ ~16 back). */
const ANSWER_WINDOW = 20;

/** Reads last_seen too; falls back to plain rows if migration 007 isn't applied yet. */
async function selectPlayers(code: string) {
  const db = getClient();
  const r = await db.from('players').select('id,name,last_seen').eq('room_code', code).order('joined_at');
  if (!r.error) return r;
  return db.from('players').select('id,name').eq('room_code', code).order('joined_at');
}

/** Room row is gone (host ended the game / cleanup). */
export const GONE = 'gone' as const;

async function fetchAll(code: string): Promise<RoomSnapshot | typeof GONE | null> {
  const db = getClient();
  const r = await db.from('rooms').select('host_id,state').eq('code', code).maybeSingle();
  if (!r.error && !r.data) return GONE;
  if (r.error || !r.data) return null;
  const room = r.data as RoomSnapshot['room'];
  const since = Math.max(0, room.state.round - ANSWER_WINDOW);
  const [p, v, a, rd] = await Promise.all([
    selectPlayers(code),
    db.from('votes').select('voter_id,target_id,round').eq('room_code', code).gte('round', since),
    db.from('answers').select('player_id,round,value').eq('room_code', code).gte('round', since),
    db.from('ready').select('player_id,round').eq('room_code', code).gte('round', since),
  ]);
  if (p.error || v.error || a.error) return null;
  const rows = (p.data ?? []) as PlayerRow[];
  const now = serverNow();
  return {
    room,
    players: markAway(rows, now),
    hostAway: hostIsAway(rows, room.host_id, now),
    votes: (v.data ?? []) as VoteRow[],
    answers: (a.data ?? []) as AnswerRow[],
    // Before migration 009 the table is missing: the error is ignored (no Klar rows, host fallback still works).
    ready: rd.error ? [] : ((rd.data ?? []) as ReadyRow[]),
  };
}

export function subscribe(code: string, onChange: (s: RoomSnapshot) => void, onGone?: () => void): () => void {
  const c = normCode(code);
  const db = getClient();
  let active = true;
  let seq = 0;
  let goneN = 0;
  const refetch = async () => {
    const mine = ++seq;
    try {
      const snap = await fetchAll(c);
      if (!active || mine !== seq) return;
      if (snap === GONE) {
        // Two reads in a row, so one odd read never ends somebody's game.
        if (++goneN >= 2) onGone?.();
        else setTimeout(() => void refetch(), 1500);
        return;
      }
      goneN = 0;
      if (snap) onChange(snap);
    } catch {
      goneN = 0;
      /* transient network error; next event retries */
    }
  };
  const onEvent = () => void refetch();
  const channel = db
    .channel(`room-${c}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${c}` }, onEvent)
    // Not '*': heartbeat UPDATEs (every 20 s per phone) must not trigger refetches; the 5 s poll picks up away/back.
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'players', filter: `room_code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: `room_code=eq.${c}` }, onEvent)
    // Realtime does not deliver filtered DELETE events, so listen unfiltered.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'players' }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `room_code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'answers' }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ready', filter: `room_code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ready' }, onEvent)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'rooms' }, onEvent)
    .subscribe((status: string) => {
      if (status === 'SUBSCRIBED') void refetch();
    });
  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') void refetch();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  const poll = setInterval(() => void refetch(), 5000);
  void refetch();
  return () => {
    active = false;
    clearInterval(poll);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    void db.removeChannel(channel);
  };
}

/** Fresh read of the room's current state (used to compare-and-set before auto-writes). */
export async function readState(code: string): Promise<GameState | null> {
  const r = await getClient().from('rooms').select('state').eq('code', normCode(code)).maybeSingle();
  return r.error || !r.data ? null : (r.data as { state: GameState }).state;
}

export async function setState(code: string, state: GameState): Promise<void> {
  const { error } = await getClient().from('rooms').update({ state: { ...state, v: APP_VERSION } }).eq('code', normCode(code));
  fail(error);
}

export async function vote(code: string, round: number, targetId: string): Promise<void> {
  const { error } = await getClient()
    .from('votes')
    .upsert(
      { room_code: normCode(code), round, voter_id: getPlayerId(), target_id: targetId },
      { onConflict: 'room_code,round,voter_id' },
    );
  fail(error);
}

export async function answer(code: string, round: number, value: string): Promise<void> {
  const { error } = await getClient()
    .from('answers')
    .upsert(
      { room_code: normCode(code), round, player_id: getPlayerId(), value },
      { onConflict: 'room_code,round,player_id' },
    );
  fail(error);
}

/** "Klar ✓" (on) or take it back (off) for this round. */
export async function setReady(code: string, round: number, on: boolean): Promise<void> {
  const db = getClient();
  const c = normCode(code);
  if (on) {
    const { error } = await db
      .from('ready')
      .upsert({ room_code: c, round, player_id: getPlayerId() }, { onConflict: 'room_code,round,player_id' });
    fail(error);
    return;
  }
  const { error } = await db.from('ready').delete().eq('room_code', c).eq('round', round).eq('player_id', getPlayerId());
  fail(error);
}

/** Host: delete the room and everything in it (RPC checks that I am the host and the phase is 'ended'). */
export async function endRoom(code: string): Promise<boolean> {
  const { data, error } = await getClient().rpc('end_room', { p_code: normCode(code), p_player: getPlayerId() });
  fail(error);
  return data === true;
}

export async function claimHost(code: string): Promise<void> {
  const { error } = await getClient()
    .from('rooms')
    .update({ host_id: getPlayerId() })
    .eq('code', normCode(code));
  fail(error);
}

export async function leaveRoom(code: string): Promise<void> {
  const { error } = await getClient()
    .from('players')
    .delete()
    .eq('room_code', normCode(code))
    .eq('id', getPlayerId());
  clearLastRoom();
  fail(error);
}
