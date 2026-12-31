import type { Card, GameState, Player } from '../game/types';
import { DEFAULT_CARDS } from '../game/cards';
import { newGame } from '../game/logic';
import { APP_VERSION } from '../config';
import { SUPABASE_URL, SUPABASE_KEY } from '../config';
import type { ReadyRow } from '../game/advance';
import { computeOffset, hostIsAway, markAway, type PlayerRow } from '../game/presence';
import { getClient } from './supabase';
import { dbMessage } from './dbError';
import { getPlayerId, getLastRoom, setLastRoom, clearLastRoom, markRoomClosed, touchNativeRoom } from './identity';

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
  if (error) throw new Error(dbMessage(error));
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
      throw new Error(dbMessage(error));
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
  if (others.length >= MAX_PLAYERS) throw new Error(`Rummet er fuldt (højst ${MAX_PLAYERS})`);

  const { error } = await db.from('players').upsert({ id, room_code: c, name: n });
  if (error) {
    if ((error as { code?: string }).code === '23505') throw new Error('Navnet er taget');
    throw new Error(dbMessage(error));
  }
  setLastRoom(c);
  void touchPlayer();
}

/** Heartbeat (fire and forget; also works before migration 007 is applied – the error is ignored). */
/** Server clock minus local clock in ms (0 until a heartbeat returned the server time; void RPC → stays 0). */
let serverOffset = 0;
/** Slower replies than this say too little about the server's clock: the error can be half the wait. */
const CLOCK_MAX_WAIT_MS = 1500;
let clockSet = false;
export const serverNow = (): number => Date.now() + serverOffset;

export async function touchPlayer(): Promise<void> {
  touchNativeRoom();
  try {
    const t0 = Date.now();
    const r = await getClient().rpc('touch_player', { p_id: getPlayerId() });
    const t1 = Date.now();
    const off = computeOffset(t0, t1, r?.data);
    const good = t1 - t0 < CLOCK_MAX_WAIT_MS;
    if (off !== undefined && (good || !clockSet)) {
      serverOffset = off;
      clockSet ||= good;
    }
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
  const r = await db.from('players').select('id,name,last_seen,closing_at').eq('room_code', code).order('joined_at');
  if (!r.error) return r;
  return db.from('players').select('id,name').eq('room_code', code).order('joined_at');
}

/** Room row is gone (host ended the game / cleanup). */
export const GONE = 'gone' as const;

/** Newest round seen per room: lets the answers/votes/ready reads start in parallel with the room read. */
const knownRound = new Map<string, number>();

async function fetchAll(code: string): Promise<RoomSnapshot | typeof GONE | null> {
  const db = getClient();
  // One round trip instead of two: everything is requested at once, using the last known round for the window.
  // (A window that is too wide is harmless; if the round went backwards – new game in the same room – we re-read below.)
  const guess = Math.max(0, (knownRound.get(code) ?? 0) - ANSWER_WINDOW);
  const readRest = (since: number) =>
    Promise.all([
      selectPlayers(code),
      db.from('votes').select('voter_id,target_id,round').eq('room_code', code).gte('round', since),
      db.from('answers').select('player_id,round,value').eq('room_code', code).gte('round', since),
      db.from('ready').select('player_id,round').eq('room_code', code).gte('round', since),
    ]);
  const [r, rest] = await Promise.all([db.from('rooms').select('host_id,state').eq('code', code).maybeSingle(), readRest(guess)]);
  if (!r.error && !r.data) return GONE;
  if (r.error || !r.data) return null;
  const room = r.data as RoomSnapshot['room'];
  const since = Math.max(0, room.state.round - ANSWER_WINDOW);
  knownRound.set(code, room.state.round);
  const [p, v, a, rd] = since < guess ? await readRest(since) : rest;
  if (p.error || v.error || a.error) return null;
  const rows = (p.data ?? []) as PlayerRow[];
  const now = serverNow();
  return {
    room,
    players: markAway(rows, now),
    hostAway: hostIsAway(rows, room.host_id, now),
    votes: ((v.data ?? []) as VoteRow[]).filter((x) => x.round >= since),
    answers: ((a.data ?? []) as AnswerRow[]).filter((x) => x.round >= since),
    // Before migration 009 the table is missing: the error is ignored (no Klar rows, host fallback still works).
    ready: rd.error ? [] : ((rd.data ?? []) as ReadyRow[]).filter((x) => x.round >= since),
  };
}

type Rec = Record<string, unknown>;
export interface Change {
  table: string;
  eventType: string;
  new?: Rec;
  old?: Rec;
}

const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number';

/**
 * Applies one realtime change to the last snapshot, so the screen can update without waiting for a refetch.
 * Returns the new snapshot, 'ignore' when the event cannot concern this room, or null when the payload is not
 * enough to be sure (caller refetches). A confirming refetch always follows applied changes.
 */
export function applyChange(snap: RoomSnapshot, code: string, ch: Change, now: number): RoomSnapshot | 'ignore' | null {
  const n = ch.new;
  const o = ch.old;
  const upsert = ch.eventType === 'INSERT' || ch.eventType === 'UPDATE';
  const del = ch.eventType === 'DELETE';
  if (ch.table === 'rooms') {
    if (del) return o && str(o.code) && o.code !== code ? 'ignore' : null;
    // A changed host needs the presence flags recomputed; a missing state means an unchanged TOASTed column.
    if (!upsert || !n || n.code !== code || n.host_id !== snap.room.host_id || !n.state || typeof n.state !== 'object') return null;
    const state = n.state as GameState;
    // Older than what is on screen (a fetch overtook this message): never step back. 'ended' is written without the counter check.
    if (state.phase !== 'ended' && (state.seq ?? 0) < (snap.room.state.seq ?? 0)) return 'ignore';
    return { ...snap, room: { host_id: snap.room.host_id, state } };
  }
  if (ch.table === 'players') {
    if (del) {
      if (!o || !str(o.id)) return null;
      return snap.players.some((p) => p.id === o.id) ? { ...snap, players: snap.players.filter((p) => p.id !== o.id) } : 'ignore';
    }
    if (ch.eventType !== 'INSERT' || !n || n.room_code !== code || !str(n.id) || !str(n.name) || n.id === snap.room.host_id) return null;
    const row = markAway([{ id: n.id, name: n.name, last_seen: str(n.last_seen) ? n.last_seen : null, closing_at: str(n.closing_at) ? n.closing_at : null }], now)[0];
    const i = snap.players.findIndex((p) => p.id === row.id);
    const players = i >= 0 ? snap.players.map((p, k) => (k === i ? row : p)) : [...snap.players, row];
    return { ...snap, players };
  }
  if (ch.table === 'votes') {
    if (!upsert || !n || n.room_code !== code || !str(n.voter_id) || !str(n.target_id) || !num(n.round)) return null;
    const row: VoteRow = { voter_id: n.voter_id, target_id: n.target_id, round: n.round };
    return { ...snap, votes: [...snap.votes.filter((v) => !(v.voter_id === row.voter_id && v.round === row.round)), row] };
  }
  if (ch.table === 'answers') {
    if (del) {
      if (!o || !str(o.player_id) || !num(o.round)) return null;
      if (str(o.room_code) && o.room_code !== code) return 'ignore';
      return { ...snap, answers: snap.answers.filter((a) => !(a.player_id === o.player_id && a.round === o.round)) };
    }
    if (!upsert || !n || n.room_code !== code || !str(n.player_id) || !str(n.value) || !num(n.round)) return null;
    const row: AnswerRow = { player_id: n.player_id, round: n.round, value: n.value };
    return { ...snap, answers: [...snap.answers.filter((a) => !(a.player_id === row.player_id && a.round === row.round)), row] };
  }
  if (ch.table === 'ready') {
    const ready = snap.ready ?? [];
    if (del) {
      if (!o || !str(o.player_id) || !num(o.round)) return null;
      if (str(o.room_code) && o.room_code !== code) return 'ignore';
      return { ...snap, ready: ready.filter((r) => !(r.player_id === o.player_id && r.round === o.round)) };
    }
    if (!upsert || !n || n.room_code !== code || !str(n.player_id) || !num(n.round)) return null;
    const row: ReadyRow = { player_id: n.player_id, round: n.round };
    return { ...snap, ready: [...ready.filter((r) => !(r.player_id === row.player_id && r.round === row.round)), row] };
  }
  return null;
}

/** Minimum time between two fetch starts; bursts of events within it end up as one trailing fetch. */
export const FETCH_GAP_MS = 150;
/** Confirming refetch after a change that was already applied from its payload. Only a safety net, so it may wait: 15 phones confirming every tap kept the database busy. */
export const CONFIRM_DELAY_MS = 700;
/** Random extra wait on the confirming refetch, so 20 phones don't all hit the database at once. */
export const CONFIRM_JITTER_MS = 500;

/**
 * Coalesces refetch requests: at most one fetch in flight, fetch starts at least `gap` ms apart, and requests
 * that arrive meanwhile become a single trailing fetch. `ask(0)` on an idle scheduler fetches immediately.
 */
export function createFetchScheduler(run: () => Promise<void>, gap = FETCH_GAP_MS): { ask(delayMs?: number): void; stop(): void } {
  let inflight = false;
  let stopped = false;
  let due = Infinity;
  let lastStart = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = async (): Promise<void> => {
    if (stopped || inflight) return;
    due = Infinity;
    inflight = true;
    lastStart = Date.now();
    try {
      await run();
    } catch {
      /* run() handles its own errors */
    } finally {
      inflight = false;
      if (!stopped && due < Infinity) arm();
    }
  };
  const arm = (): void => {
    clearTimeout(timer);
    if (inflight) return; // go() re-arms when the fetch ends
    const wait = Math.max(due, lastStart + gap) - Date.now();
    if (wait <= 0) void go();
    else timer = setTimeout(() => void go(), wait);
  };
  return {
    ask(delayMs = 0) {
      if (stopped) return;
      const t = Date.now() + delayMs;
      if (t < due) {
        due = t;
        arm();
      }
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

/** Refetch of the active subscription (see refreshRoom). */
let askRefresh: (() => void) | null = null;

/** Fetch a fresh snapshot now instead of waiting for realtime or the poll. */
export function refreshRoom(): void {
  askRefresh?.();
}

export function subscribe(code: string, onChange: (s: RoomSnapshot) => void, onGone?: () => void): () => void {
  const c = normCode(code);
  const db = getClient();
  let active = true;
  let goneN = 0;
  /** Last snapshot handed out (fetched, or fetched + applied changes). */
  let cur: RoomSnapshot | null = null;
  /** Bumped whenever a change was applied from a payload: a fetch that started earlier may be older than `cur`. */
  let epoch = 0;
  const refetch = async () => {
    const started = epoch;
    try {
      const snap = await fetchAll(c);
      if (!active) return;
      if (snap === GONE) {
        // Two reads in a row, so one odd read never ends somebody's game.
        if (++goneN >= 2) onGone?.();
        else setTimeout(() => sched.ask(0), 1500);
        return;
      }
      goneN = 0;
      if (snap && started === epoch) {
        cur = snap;
        onChange(snap);
      }
    } catch {
      goneN = 0;
      /* transient network error; next event retries */
    }
  };
  const sched = createFetchScheduler(refetch);
  const ask = () => sched.ask(0);
  askRefresh = ask;
  const onEvent = (table: string) => (payload: unknown) => {
    const p = (payload ?? {}) as { eventType?: string; new?: Rec; old?: Rec };
    const res = cur && p.eventType ? applyChange(cur, c, { table, eventType: p.eventType, new: p.new, old: p.old }, serverNow()) : null;
    if (res === 'ignore') return;
    if (res === null) {
      sched.ask(0);
      return;
    }
    epoch++;
    cur = res;
    onChange(res);
    sched.ask(CONFIRM_DELAY_MS + Math.random() * CONFIRM_JITTER_MS);
  };
  const channel = db
    .channel(`room-${c}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${c}` }, onEvent('rooms'))
    // Not '*': heartbeat UPDATEs (every 20 s per phone) must not trigger refetches; the 5 s poll picks up away/back.
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'players', filter: `room_code=eq.${c}` }, onEvent('players'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: `room_code=eq.${c}` }, onEvent('votes'))
    // Realtime does not deliver filtered DELETE events, so listen unfiltered.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'players' }, onEvent('players'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `room_code=eq.${c}` }, onEvent('answers'))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'answers' }, onEvent('answers'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ready', filter: `room_code=eq.${c}` }, onEvent('ready'))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ready' }, onEvent('ready'))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'rooms' }, onEvent('rooms'))
    .subscribe((status: string) => {
      if (status === 'SUBSCRIBED') sched.ask(0);
    });
  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') sched.ask(0);
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  const poll = setInterval(() => sched.ask(0), 5000);
  sched.ask(0);
  return () => {
    active = false;
    if (askRefresh === ask) askRefresh = null;
    sched.stop();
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
  const { error } = await getClient().from('rooms').update({ state: { ...state, v: APP_VERSION, seq: (state.seq ?? 0) + 1 } }).eq('code', normCode(code));
  fail(error);
}

/** What must still hold in the database for an auto-write to go through. */
export interface WriteGuard {
  round: number;
  phase: string;
  /** state.seq the new state was built on. Required, so no caller can forget it (undefined = nothing written yet). */
  seq: number | undefined;
  /** "Del ud": only while no split has been locked in yet. */
  noGivSplit?: boolean;
}

/**
 * Compare-and-set in ONE request: writes only if round/phase/seq (and optionally "no giv split yet") still match in the
 * database. Replaces readState + setState (two round trips) for the host's auto-advances. Returns false when the
 * state had moved on and nothing was written.
 */
export async function setStateIf(code: string, state: GameState, guard: WriteGuard): Promise<boolean> {
  let q = getClient()
    .from('rooms')
    .update({ state: { ...state, v: APP_VERSION, seq: (guard.seq ?? 0) + 1 } })
    .eq('code', normCode(code))
    .eq('state->>round', String(guard.round))
    .eq('state->>phase', guard.phase);
  q = guard.seq === undefined ? q.is('state->>seq', null) : q.eq('state->>seq', String(guard.seq));
  if (guard.noGivSplit) q = q.is('state->current->giv->>split', null);
  const { data, error } = await q.select('code');
  fail(error);
  return Array.isArray(data) && data.length > 0;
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

/**
 * Take over from a host who is gone (RPC claim_host; direct host_id updates are rejected by the database).
 * False when nothing changed: the host came back, or somebody else got there first.
 */
export async function claimHost(code: string, oldHost: string): Promise<boolean> {
  const { data, error } = await getClient().rpc('claim_host', { p_code: normCode(code), p_player: getPlayerId(), p_old_host: oldHost });
  fail(error);
  refreshRoom();
  return data === true;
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
