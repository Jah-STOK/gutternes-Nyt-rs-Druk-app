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
  makeRoomCode, createRoom, setReady, endRoom, joinRoom, claimHost, markClosing, setState, vote, leaveRoom, getLastRoom, subscribe,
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
    let op: () => any = () => ({ data: db[t], error: null });
    const b: any = {
      select() { return b; },
      order() { return b; },
      eq(k: string, v: any) { filters.push([k, v]); return b; },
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
        op = () => { match().forEach((r) => Object.assign(r, patch)); return { data: null, error: null }; };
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
    const match = () => db[t].filter((r) => filters.every(([k, v]) => r[k] === v) && gtes.every(([k, v]) => r[k] >= v));
    // plain select returns filtered rows
    const origSelect = b.select;
    b.select = () => { op = () => ({ data: match(), error: null }); return origSelect(); };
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
    await expect(joinRoom(code, 'P21')).rejects.toThrow('Rummet er fuldt (max 20)');
    store.set('gn_player_id', 'id3');
    await joinRoom(code, 'P3b'); // existing player may rename when full
    expect(f.db.players).toHaveLength(20);
  });

  it('createRoom retries on code collision', async () => {
    f.forceInsertErrors.push({ code: '23505', message: 'dup' }, { code: '23505', message: 'dup' });
    const { code } = await createRoom('Anna');
    expect(f.db.rooms.map((r) => r.code)).toEqual([code]);
  });

  it('claimHost sets host_id', async () => {
    const { code } = await createRoom('Anna');
    store.set('gn_player_id', 'new-host');
    await claimHost(code);
    expect(f.db.rooms[0].host_id).toBe('new-host');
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
    await new Promise((r) => setTimeout(r, 0));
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
      await vi.advanceTimersByTimeAsync(0);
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
    await new Promise((r) => setTimeout(r, 0));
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
});
