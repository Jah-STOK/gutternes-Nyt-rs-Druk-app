import type { Card, GameState, Player } from '../game/types';
import { DEFAULT_CARDS } from '../game/cards';
import { newGame } from '../game/logic';
import { APP_VERSION } from '../config';
import { getClient } from './supabase';
import { getPlayerId, getLastRoom, setLastRoom, clearLastRoom } from './identity';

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
  players: Player[];
  votes: VoteRow[];
  answers: AnswerRow[];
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
}

/** Answers older than this many rounds are not needed (forsæt reads writeRound, ≤ ~16 back). */
const ANSWER_WINDOW = 20;

async function fetchAll(code: string): Promise<RoomSnapshot | null> {
  const db = getClient();
  const r = await db.from('rooms').select('host_id,state').eq('code', code).maybeSingle();
  if (r.error || !r.data) return null;
  const room = r.data as RoomSnapshot['room'];
  const since = Math.max(0, room.state.round - ANSWER_WINDOW);
  const [p, v, a] = await Promise.all([
    db.from('players').select('id,name').eq('room_code', code).order('joined_at'),
    db.from('votes').select('voter_id,target_id,round').eq('room_code', code).gte('round', since),
    db.from('answers').select('player_id,round,value').eq('room_code', code).gte('round', since),
  ]);
  if (p.error || v.error || a.error) return null;
  return {
    room,
    players: (p.data ?? []) as Player[],
    votes: (v.data ?? []) as VoteRow[],
    answers: (a.data ?? []) as AnswerRow[],
  };
}

export function subscribe(code: string, onChange: (s: RoomSnapshot) => void): () => void {
  const c = normCode(code);
  const db = getClient();
  let active = true;
  let seq = 0;
  const refetch = async () => {
    const mine = ++seq;
    try {
      const snap = await fetchAll(c);
      if (active && snap && mine === seq) onChange(snap);
    } catch {
      /* transient network error; next event retries */
    }
  };
  const onEvent = () => void refetch();
  const channel = db
    .channel(`room-${c}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: `room_code=eq.${c}` }, onEvent)
    // Realtime does not deliver filtered DELETE events, so listen unfiltered.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'players' }, onEvent)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `room_code=eq.${c}` }, onEvent)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'answers' }, onEvent)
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
