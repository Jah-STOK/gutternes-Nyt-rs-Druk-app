import { describe, it, expect, beforeEach, vi } from 'vitest';

const store = new Map<string, string>();
const sstore = new Map<string, string>();
(globalThis as any).sessionStorage = {
  getItem: (k: string) => (sstore.has(k) ? sstore.get(k)! : null),
  setItem: (k: string, v: string) => void sstore.set(k, String(v)),
  removeItem: (k: string) => void sstore.delete(k),
};
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

import { setClientForTests } from './supabase';
import {
  makeRoomCode, createRoom, setReady, applyChange, createFetchScheduler, setStateIf, FETCH_GAP_MS, CONFIRM_DELAY_MS, CONFIRM_JITTER_MS, endRoom, joinRoom, claimHost, markClosing, setState, vote, leaveRoom, getLastRoom, subscribe,
} from './room';
import { APP_VERSION } from '../config';
import { getPlayerId, takeClosedRoom } from './identity';

type Row = Record<string, any>;
function makeFake() {
  const db: Record<string, Row[]> = { rooms: [], players: [], votes: [], answers: [], ready: [] };
  const pk: Record<string, string[]> = {
    rooms: ['code'], players: ['id'], votes: ['room_code', 'round', 'voter_id'], answers: ['room_code', 'round', 'player_id'], ready: ['room_code', 'round', 'player_id'],
  };
  const forceInsertErrors: any[] = [];
  const channels: any[] = [];
  const removed: any[] = [];
  function from(t: string) {
    const filters: [string, any][] = [];
    const gtes: [string, number][] = [];
    const nulls: string[] = [];
    let mutated = false;
    let returning = false;
    // 'state->>round' / 'state->current->giv->>split': follow the path like PostgREST does (text result).
    const at = (r: Row, k: string) => {
      const [head, ...path] = k.split(/->>?/);
      let v: any = r[head];
      for (const seg of path) v = v == null ? undefined : v[seg];
      return path.length && v != null ? String(v) : v;
    };
    let op: () => any = () => ({ data: db[t], error: null });
    const b: any = {
      select() { return b; },
      order() { return b; },
      eq(k: string, v: any) { filters.push([k, v]); return b; },
      is(k: string, _v: null) { nulls.push(k); return b; },
      gte(k: string, v: number) { gtes.push([k, v]); return b; },
      insert(row: Row) {
        op = () => {
          if (forceInsertErrors.length) return { data: null, error: forceInsertErrors.shift() };
          if (db[t].some((r) => pk[t].every((k) => r[k] === row[k])))
            return { data: null, error: { code: '23505', message: 'dup' } };
          db[t].push({ ...row }); return { data: null, error: null };
        }; return b;
      },
      upsert(row: Row) {
        op = () => {
          const i = db[t].findIndex((r) => pk[t].every((k) => r[k] === row[k]));
          if (i >= 0) db[t][i] = { ...db[t][i], ...row }; else db[t].push({ ...row });
          return { data: null, error: null };
        }; return b;
      },
      update(patch: Row) {
        mutated = true;
        op = () => { const m = match(); m.forEach((r) => Object.assign(r, patch)); return { data: returning ? m.map((r) => ({ ...r })) : null, error: null }; };
        return b;
      },
      delete() {
        op = () => { const m = match(); db[t] = db[t].filter((r) => !m.includes(r)); return { data: null, error: null }; };
        return b;
      },
      maybeSingle() {
        op = () => ({ data: match()[0] ?? null, error: null }); return b;
      },
      then(res: any, rej: any) { return Promise.resolve(op()).then(res, rej); },
    };
    const match = () => db[t].filter((r) => filters.every(([k, v]) => at(r, k) === v) && nulls.every((k) => at(r, k) == null) && gtes.every(([k, v]) => r[k] >= v));
    // plain select returns filtered rows
    const origSelect = b.select;
    b.select = () => {
      if (mutated) { returning = true; return b; }
      op = () => ({ data: match(), error: null });
      return origSelect();
    };
    return b;
  }
  const client = {
    from,
    rpc: vi.fn(async (_fn: string, _args: any) => ({ data: null, error: null })),
    channel: (name: string) => {
      const ch: any = { name, handlers: [] as any[], on(_t: string, cfg: any, cb: any) { ch.handlers.push({ cfg, cb }); return ch; }, subscribe(cb?: any) { ch.statusCb = cb; return ch; } };
      channels.push(ch); return ch;
    },
    removeChannel: vi.fn(async (ch: any) => { removed.push(ch); }),
  };
  return { client, db, channels, removed, forceInsertErrors };
}

let f: ReturnType<typeof makeFake>;
beforeEach(() => {
  store.clear();
  f = makeFake();
  setClientForTests(f.client);
});

describe('room service', () => {
  it('makeRoomCode uses allowed alphabet', () => {
    for (let i = 0; i < 200; i++) expect(makeRoomCode()).toMatch(/^[ABCDEFGHJKLMNPRSTUVWXYZ]{4}$/);
  });

  it('rejoin keeps player id', async () => {
    const { code } = await createRoom('Anna');
    const id = getPlayerId();
    expect(getPlayerId()).toBe(id);
    await joinRoom(code.toLowerCase() + ' ', 'Anna2');
    expect(f.db.players).toHaveLength(1);
    expect(f.db.players[0].id).toBe(id);
    expect(f.db.players[0].name).toBe('Anna2');
    expect(getLastRoom()).toBe(code);
    expect(f.db.rooms[0].state.phase).toBe('lobby');
    expect(f.db.rooms[0].host_id).toBe(id);
  });

  it('joinRoom rejects taken name', async () => {
    const { code } = await createRoom('Anna');
    store.set('gn_player_id', 'other-id');
    await expect(joinRoom(code, ' Anna ')).rejects.toThrow('Navnet er taget');
  });

  it('joinRoom rejects missing room and empty name', async () => {
    await expect(joinRoom('ABCD', 'X')).rejects.toThrow('Rummet findes ikke');
    const { code } = await createRoom('Anna');
    await expect(joinRoom(code, '  ')).rejects.toThrow('Skriv dit navn');
  });

  it('joinRoom rejects 16th player', async () => {
    const { code } = await createRoom('P0');
    for (let i = 1; i < 20; i++) {
      store.set('gn_player_id', 'id' + i);
      await joinRoom(code, 'P' + i);
    }
    expect(f.db.players).toHaveLength(20);
    store.set('gn_player_id', 'id21');
    await expect(joinRoom(code, 'P21')).rejects.toThrow('Rummet er fuldt (højst 20)');
    store.set('gn_player_id', 'id3');
    await joinRoom(code, 'P3b'); // existing player may rename when full
    expect(f.db.players).toHaveLength(20);
  });

  it('createRoom retries on code collision', async () => {
    f.forceInsertErrors.push({ code: '23505', message: 'dup' }, { code: '23505', message: 'dup' });
    const { code } = await createRoom('Anna');
    expect(f.db.rooms.map((r) => r.code)).toEqual([code]);
  });

  it('claimHost asks the claim_host RPC and returns its answer', async () => {
    store.set('gn_player_id', 'new-host');
    f.client.rpc.mockResolvedValueOnce({ data: true, error: null } as any);
    await expect(claimHost(' abcd ', 'old-host')).resolves.toBe(true);
    expect(f.client.rpc).toHaveBeenLastCalledWith('claim_host', { p_code: 'ABCD', p_player: 'new-host', p_old_host: 'old-host' });
    await expect(claimHost('ABCD', 'old-host')).resolves.toBe(false);
  });

  it('vote upserts so vote can change', async () => {
    const { code } = await createRoom('Anna');
    await vote(code, 1, 'a');
    await vote(code, 1, 'b');
    expect(f.db.votes).toHaveLength(1);
    expect(f.db.votes[0].target_id).toBe('b');
  });

  it('leaveRoom deletes player and clears last room', async () => {
    const { code } = await createRoom('Anna');
    await leaveRoom(code);
    expect(f.db.players).toHaveLength(0);
    expect(getLastRoom()).toBeNull();
  });

  it('fetchAll only returns answers from recent rounds', async () => {
    const { code } = await createRoom('Anna');
    f.db.rooms[0].state.round = 30;
    f.db.answers.push({ room_code: code, round: 5, player_id: 'x', value: 'old' }, { room_code: code, round: 12, player_id: 'x', value: 'new' });
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls[0].answers.map((a: any) => a.value)).toEqual(['new']);
    un();
  });

  it('fetchAll only returns votes from recent rounds', async () => {
    const { code } = await createRoom('Anna');
    f.db.rooms[0].state.round = 30;
    f.db.votes.push({ room_code: code, round: 5, voter_id: 'x', target_id: 'y' }, { room_code: code, round: 12, voter_id: 'x', target_id: 'z' });
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls[0].votes.map((v: any) => v.target_id)).toEqual(['z']);
    un();
  });

  it('setState stamps the app version', async () => {
    const { code } = await createRoom('Anna');
    await setState(code, { ...f.db.rooms[0].state, round: 2 });
    expect(f.db.rooms[0].state.v).toBe(APP_VERSION);
  });

  it('subscribe fetches, refetches on event, and unsubscribes', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(1);
    expect(calls[0].players).toHaveLength(1);
    const ch = f.channels[0];
    expect(ch.handlers).toHaveLength(9);
    expect(ch.handlers[4].cfg.table).toBe('answers');
    expect(ch.handlers[3].cfg).toEqual({ event: 'DELETE', schema: 'public', table: 'players' });
    expect(ch.handlers[0].cfg.filter).toBe(`code=eq.${code}`);
    expect(ch.handlers[1].cfg.filter).toBe(`room_code=eq.${code}`);
    ch.handlers[1].cb({});
    // The initial fetch just started: the refetch is held back by the 150 ms minimum gap.
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(1);
    await new Promise((r) => setTimeout(r, FETCH_GAP_MS + 50));
    expect(calls).toHaveLength(2);
    un();
    expect(f.removed).toContain(ch);
  });

  it('refetches on SUBSCRIBED, polls every 5s, stops after unsubscribe', async () => {
    vi.useFakeTimers();
    try {
      const { code } = await createRoom('Anna');
      const calls: any[] = [];
      const un = subscribe(code, (s) => calls.push(s));
      await vi.advanceTimersByTimeAsync(0);
      const base = calls.length;
      f.channels[0].statusCb('SUBSCRIBED');
      await vi.advanceTimersByTimeAsync(FETCH_GAP_MS);
      expect(calls.length).toBe(base + 1);
      await vi.advanceTimersByTimeAsync(5000);
      expect(calls.length).toBe(base + 2);
      un();
      await vi.advanceTimersByTimeAsync(10000);
      expect(calls.length).toBe(base + 2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores stale out-of-order refetch results', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    calls.length = 0;
    const ch = f.channels[0];
    ch.handlers[1].cb({});
    ch.handlers[1].cb({});
    await new Promise((r) => setTimeout(r, FETCH_GAP_MS + 50));
    expect(calls).toHaveLength(1);
    un();
  });

  it('room is remembered in sessionStorage only; an old localStorage key is dropped, not used', async () => {
    sstore.clear();
    store.set('gn_last_room', 'OLDX');
    expect(getLastRoom()).toBeNull();
    expect(store.has('gn_last_room')).toBe(false);
    const { code } = await createRoom('Anna');
    expect(sstore.get('gn_last_room')).toBe(code);
    expect(store.has('gn_last_room')).toBe(false);
  });

  it('snapshot marks players unseen for >60 s as away (vs. server-adjusted now) and a stale host as hostAway', async () => {
    const { code } = await createRoom('Anna');
    const me = getPlayerId();
    const t = Date.now();
    f.db.players[0].last_seen = new Date(t - 40_000).toISOString();
    f.db.players.push({ id: 'zz', room_code: code, name: 'Bo', last_seen: new Date(t - 100_000).toISOString() });
    f.db.players.push({ id: 'yy', room_code: code, name: 'Cy', last_seen: new Date(t).toISOString() });
    f.db.players.push({ id: 'ww', room_code: code, name: 'Old' }); // old client, no last_seen
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    un();
    const s = calls[calls.length - 1];
    expect(s.players.map((p: any) => [p.id === me ? 'me' : p.id, !!p.away])).toEqual([['me', false], ['zz', true], ['yy', false], ['ww', false]]);
    expect(s.players[0]).not.toHaveProperty('last_seen');
    expect(s.hostAway).toBe(true);
  });

  it('markClosing flags the row via keepalive RPC instead of deleting it, and parks the room for a reload', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    (globalThis as any).fetch = (url: string, init: any) => { calls.push([url, init]); return Promise.resolve({}); };
    markClosing(code);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toMatch(/\/rest\/v1\/rpc\/mark_closing$/);
    expect(calls[0][1]).toMatchObject({ method: 'POST', keepalive: true });
    expect(JSON.parse(calls[0][1].body)).toEqual({ p_id: getPlayerId() });
    expect(f.db.players).toHaveLength(1);
    expect(getLastRoom()).toBeNull();
    expect(takeClosedRoom()).toBe(code);
    expect(takeClosedRoom()).toBeNull();
  });

  it('setReady upserts one row per round/player and un-ready deletes it', async () => {
    const { code } = await createRoom('Anna');
    await setReady(code, 3, true);
    await setReady(code, 3, true);
    await setReady(code, 4, true);
    expect(f.db.ready).toHaveLength(2);
    await setReady(code, 3, false);
    expect(f.db.ready.map((r) => r.round)).toEqual([4]);
  });

  it('snapshot carries the ready rows of the current window', async () => {
    const { code } = await createRoom('Anna');
    await setReady(code, 0, true);
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    un();
    expect(calls[calls.length - 1].ready).toEqual([{ room_code: code, round: 0, player_id: getPlayerId() }]);
  });

  it('endRoom calls the RPC with room code and my player id', async () => {
    const { code } = await createRoom('Anna');
    await endRoom(code.toLowerCase());
    expect(f.client.rpc).toHaveBeenCalledWith('end_room', { p_code: code, p_player: getPlayerId() });
  });

  it('reports a deleted room (two empty reads in a row)', async () => {
    const { code } = await createRoom('Anna');
    f.db.rooms.length = 0;
    const onGone = vi.fn();
    const un = subscribe(code, () => undefined, onGone);
    await new Promise((r) => setTimeout(r, 1700));
    un();
    expect(onGone).toHaveBeenCalledTimes(1);
  });

  it('setStateIf refuses a write built on an older version of the same round, and counts every write', async () => {
    const { code } = await createRoom('Anna');
    const st = { ...f.db.rooms[0].state, phase: 'game', round: 4 };
    f.db.rooms[0].state = st;
    expect(await setStateIf(code, st, { round: 4, phase: 'game', seq: undefined })).toBe(true);
    expect(f.db.rooms[0].state.seq).toBe(1);
    expect(await setStateIf(code, st, { round: 4, phase: 'game', seq: undefined })).toBe(false);
    expect(await setStateIf(code, st, { round: 4, phase: 'game', seq: 1 })).toBe(true);
    expect(f.db.rooms[0].state.seq).toBe(2);
  });

  it('setStateIf is a one-request compare-and-set on round + phase (and an optional "no giv split yet")', async () => {
    const { code } = await createRoom('Anna');
    const st = f.db.rooms[0].state;
    f.db.rooms[0].state = { ...st, phase: 'card', round: 4, current: { giv: { playerId: 'p1', sips: 5 } } };
    const reads = vi.spyOn(f.client, 'from');
    expect(await setStateIf(code, { ...f.db.rooms[0].state, round: 5 }, { round: 3, phase: 'card', seq: undefined })).toBe(false);
    expect(f.db.rooms[0].state.round).toBe(4);
    expect(await setStateIf(code, { ...f.db.rooms[0].state, round: 5 }, { round: 4, phase: 'result', seq: undefined })).toBe(false);
    expect(await setStateIf(code, { ...f.db.rooms[0].state, round: 5 }, { round: 4, phase: 'card', seq: undefined, noGivSplit: true })).toBe(true);
    expect(f.db.rooms[0].state.round).toBe(5);
    expect(f.db.rooms[0].state.v).toBe(APP_VERSION);
    expect(reads).toHaveBeenCalledTimes(3); // exactly one request each, never a separate read
    f.db.rooms[0].state = { ...f.db.rooms[0].state, round: 6, current: { giv: { playerId: 'p1', sips: 5, split: { p2: 5 } } } };
    expect(await setStateIf(code, { ...f.db.rooms[0].state, round: 7 }, { round: 6, phase: 'card', seq: 1, noGivSplit: true })).toBe(false);
    expect(f.db.rooms[0].state.round).toBe(6);
  });

  it('applies a realtime payload at once (no fetch), then confirms with one refetch', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(1);
    const ch = f.channels[0];
    const readySpy = vi.spyOn(f.client, 'from');
    // handlers[6] = ready '*' (see the handler order above)
    ch.handlers[6].cb({ eventType: 'INSERT', new: { room_code: code, round: 0, player_id: getPlayerId() }, old: {} });
    expect(calls).toHaveLength(2); // synchronous: no round trip
    expect(calls[1].ready).toEqual([{ player_id: getPlayerId(), round: 0 }]);
    expect(readySpy).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, CONFIRM_DELAY_MS + CONFIRM_JITTER_MS + FETCH_GAP_MS + 50));
    expect(readySpy).toHaveBeenCalled(); // the confirming refetch (DB has no such ready row → snapshot corrected)
    expect(calls[calls.length - 1].ready).toEqual([]);
    un();
  });

  it('drops a fetch that started before an applied payload (it would be older than what is on screen)', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, FETCH_GAP_MS + 20));
    calls.length = 0;
    // From now on the room read hangs until we let it go.
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const orig = f.client.from;
    f.client.from = ((t: string) => {
      const b: any = orig(t);
      if (t === 'rooms') { const then = b.then; b.then = (res: any, rej: any) => gate.then(() => then.call(b, res, rej)); }
      return b;
    }) as any;
    const ch = f.channels[0];
    ch.handlers[1].cb({}); // unapplicable → fetch starts (gated)
    ch.handlers[0].cb({ eventType: 'UPDATE', new: { code, host_id: getPlayerId(), state: { ...f.db.rooms[0].state, round: 9 } }, old: {} });
    expect(calls.map((c) => c.room.state.round)).toEqual([9]);
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls.map((c) => c.room.state.round)).toEqual([9]); // the older DB read (round 0) did not overwrite it
    f.client.from = orig;
    await new Promise((r) => setTimeout(r, CONFIRM_DELAY_MS + CONFIRM_JITTER_MS + FETCH_GAP_MS + 50));
    expect(calls[calls.length - 1].room.state.round).toBe(f.db.rooms[0].state.round); // confirming fetch brings the DB truth
    un();
  });

  it('ignores deletes of other rooms and of unknown players without refetching', async () => {
    const { code } = await createRoom('Anna');
    const calls: any[] = [];
    const un = subscribe(code, (s) => calls.push(s));
    await new Promise((r) => setTimeout(r, FETCH_GAP_MS + 20));
    const n = calls.length;
    const spy = vi.spyOn(f.client, 'from');
    const ch = f.channels[0];
    ch.handlers[3].cb({ eventType: 'DELETE', new: {}, old: { id: 'someone-else' } });
    ch.handlers[5].cb({ eventType: 'DELETE', new: {}, old: { room_code: 'ZZZZ', round: 1, player_id: 'x' } });
    ch.handlers[8].cb({ eventType: 'DELETE', new: {}, old: { code: 'ZZZZ' } });
    await new Promise((r) => setTimeout(r, FETCH_GAP_MS + 50));
    expect(calls).toHaveLength(n);
    expect(spy).not.toHaveBeenCalled();
    un();
  });
});

describe('applyChange', () => {
  const base = (): any => ({
    room: { host_id: 'h', state: { phase: 'card', round: 3 } },
    players: [{ id: 'h', name: 'Host' }, { id: 'a', name: 'Ann' }],
    votes: [{ voter_id: 'a', target_id: 'h', round: 3 }],
    answers: [{ player_id: 'a', round: 3, value: '1' }],
    ready: [{ player_id: 'a', round: 3 }],
  });
  const ap = (table: string, eventType: string, n?: any, o?: any) => applyChange(base(), 'ABCD', { table, eventType, new: n, old: o }, 1_000_000);
  it('a late message with an older state never puts the game back, but the end always gets through', () => {
    const now = { ...base(), room: { ...base().room, state: { ...base().room.state, seq: 9 } } };
    const room = (seq: number, phase: string) => ({ code: 'ABCD', host_id: now.room.host_id, state: { ...now.room.state, seq, phase } });
    const go = (seq: number, phase = 'card') => applyChange(now, 'ABCD', { table: 'rooms', eventType: 'UPDATE', new: room(seq, phase) }, 1_000_000);
    expect(go(8)).toBe('ignore');
    expect(go(10)).toMatchObject({ room: { state: { seq: 10 } } });
    expect(go(8, 'ended')).toMatchObject({ room: { state: { phase: 'ended' } } });
  });

  it('rooms: takes the new state, but refetches when the host changed or the state is missing', () => {
    const r: any = ap('rooms', 'UPDATE', { code: 'ABCD', host_id: 'h', state: { phase: 'result', round: 4 } });
    expect(r.room.state.round).toBe(4);
    expect(r.players).toHaveLength(2);
    expect(ap('rooms', 'UPDATE', { code: 'ABCD', host_id: 'a', state: { round: 4 } })).toBeNull();
    expect(ap('rooms', 'UPDATE', { code: 'ABCD', host_id: 'h' })).toBeNull();
    expect(ap('rooms', 'DELETE', {}, { code: 'ABCD' })).toBeNull();
    expect(ap('rooms', 'DELETE', {}, { code: 'WXYZ' })).toBe('ignore');
  });

  it('ready/votes/answers: upsert by key (a changed vote replaces the old one)', () => {
    expect((ap('ready', 'INSERT', { room_code: 'ABCD', round: 4, player_id: 'h' }) as any).ready).toHaveLength(2);
    expect((ap('ready', 'INSERT', { room_code: 'ABCD', round: 3, player_id: 'a' }) as any).ready).toHaveLength(1);
    expect((ap('ready', 'DELETE', {}, { room_code: 'ABCD', round: 3, player_id: 'a' }) as any).ready).toEqual([]);
    expect(ap('ready', 'DELETE', {}, { id: 7 })).toBeNull();
    const v: any = ap('votes', 'UPDATE', { room_code: 'ABCD', round: 3, voter_id: 'a', target_id: 'a' });
    expect(v.votes).toEqual([{ voter_id: 'a', target_id: 'a', round: 3 }]);
    const a: any = ap('answers', 'INSERT', { room_code: 'ABCD', round: 3, player_id: 'h', value: '2' });
    expect(a.answers).toHaveLength(2);
    expect(ap('answers', 'INSERT', { room_code: 'ABCD', round: 3, player_id: 'h' })).toBeNull(); // value missing
  });

  it('players: insert marks away from last_seen; delete only when we know the player', () => {
    const p: any = ap('players', 'INSERT', { room_code: 'ABCD', id: 'n', name: 'Ny', last_seen: new Date(1_000_000 - 120_000).toISOString() });
    expect(p.players[2]).toEqual({ id: 'n', name: 'Ny', away: true });
    expect((ap('players', 'DELETE', {}, { id: 'a' }) as any).players).toEqual([{ id: 'h', name: 'Host' }]);
    expect(ap('players', 'DELETE', {}, { id: 'zzz' })).toBe('ignore');
    expect(ap('players', 'DELETE', {}, {})).toBeNull();
    expect(ap('players', 'INSERT', { room_code: 'ABCD', id: 'h', name: 'Host' })).toBeNull(); // host row: presence flags need a read
  });
});

describe('createFetchScheduler', () => {
  it('runs the first ask at once, folds a burst into one trailing fetch, never two at a time', async () => {
    vi.useFakeTimers();
    try {
      let running = 0;
      let maxRunning = 0;
      let starts: number[] = [];
      const run = async () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        starts.push(Date.now());
        await new Promise((r) => setTimeout(r, 400)); // slow network
        running--;
      };
      const s = createFetchScheduler(run);
      s.ask(0);
      expect(starts).toHaveLength(1); // leading edge, synchronous
      for (let i = 0; i < 20; i++) s.ask(0); // 20 phones tap Klar
      await vi.advanceTimersByTimeAsync(300);
      expect(starts).toHaveLength(1); // still in flight
      await vi.advanceTimersByTimeAsync(200);
      expect(starts).toHaveLength(2); // one trailing fetch, started when the first one ended
      await vi.advanceTimersByTimeAsync(2000);
      expect(starts).toHaveLength(2);
      expect(maxRunning).toBe(1);
      s.stop();
      s.ask(0);
      await vi.advanceTimersByTimeAsync(1000);
      expect(starts).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps FETCH_GAP_MS between fetch starts and lets a later ask pull a delayed one forward', async () => {
    vi.useFakeTimers();
    try {
      const starts: number[] = [];
      const s = createFetchScheduler(async () => { starts.push(Date.now()); });
      const t0 = Date.now();
      s.ask(0);
      s.ask(1000); // confirming refetch, far out
      s.ask(0); // a real event pulls it forward, but not inside the gap
      await vi.advanceTimersByTimeAsync(FETCH_GAP_MS - 1);
      expect(starts).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2);
      expect(starts).toHaveLength(2);
      expect(starts[1] - t0).toBeGreaterThanOrEqual(FETCH_GAP_MS);
      await vi.advanceTimersByTimeAsync(5000);
      expect(starts).toHaveLength(2);
      s.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
