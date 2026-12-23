// Tiny local stand-in for the Supabase REST and Realtime endpoints the game uses, on a local Postgres with the real migrations.
const https = require('https'), fs = require('fs'), { Pool, types } = require('pg'), { WebSocketServer } = require('ws');
types.setTypeParser(20, Number);
const pool = new Pool({ host: '/tmp', port: 5499, user: 'postgres', database: 'postgres', max: 20 });
const LAT = +process.env.LAT || 30, RESPLAG = +process.env.RESPLAG || 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PK = { rooms: ['code'], players: ['id'], votes: ['room_code', 'round', 'voter_id'], answers: ['room_code', 'round', 'player_id'], ready: ['room_code', 'round', 'player_id'] };
const id = (s) => { if (!/^[a-z_]+$/.test(s)) throw new Error('bad id ' + s); return s; };
const col = (c) => { const p = c.split(/(->>|->)/); return id(p[0]) + p.slice(1).map((x) => (x.startsWith('->') ? x : `'${id(x)}'`)).join(''); };
const SKIP = ['select', 'order', 'on_conflict', 'columns', 'limit', 'apikey'];
const OPS = { eq: '=', gte: '>=', gt: '>', lt: '<', neq: '<>' };
function where(q, a) {
  const w = [];
  for (const [k, v] of q) {
    if (SKIP.includes(k)) continue;
    const i = v.indexOf('.'), op = v.slice(0, i), x = v.slice(i + 1);
    if (op === 'is') { w.push(`${col(k)} is ${x === 'null' ? 'null' : 'not null'}`); continue; }
    if (!OPS[op]) throw new Error('op ' + op);
    a.push(x);
    w.push(`${col(k)} ${OPS[op]} $${a.length}${k === 'round' ? '::int' : ''}`);
  }
  return w.length ? ' where ' + w.join(' and ') : '';
}
const socks = new Set();
function send(rows) {
  for (const r of rows) for (const s of socks) for (const [topic, ch] of s.ch) {
    const ids = [];
    for (const b of ch.b) {
      if (b.table !== r.tbl || (b.event !== '*' && b.event !== r.op)) continue;
      if (b.filter) {
        if (r.op === 'DELETE') continue;
        const m = b.filter.match(/^(\w+)=eq\.(.*)$/);
        if (String(r.n[m[1]]) !== m[2]) continue;
      }
      ids.push(b.id);
    }
    if (!ids.length) continue;
    const old = r.o ? Object.fromEntries(PK[r.tbl].map((k) => [k, r.o[k]])) : {}, rec = r.n || {};
    const m = JSON.stringify([ch.ref, null, topic, 'postgres_changes', { ids, data: { type: r.op, schema: 'public', table: r.tbl, commit_timestamp: new Date().toISOString(),
      columns: Object.keys(rec).map((name) => ({ name, type: 'x' })), record: rec, old_record: old, errors: null } }]);
    setTimeout(() => s.readyState === 1 && s.send(m), LAT);
  }
}
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-client-info, accept-profile, content-profile, x-retry-count', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const enc = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
const srv = https.createServer({ key: fs.readFileSync('/tmp/rig/key.pem'), cert: fs.readFileSync('/tmp/rig/cert.pem') }, async (q, s) => {
  if (q.method === 'OPTIONS') { s.writeHead(204, H); return s.end(); }
  let b = '';
  for await (const c of q) b += c;
  await sleep(LAT);
  const u = new URL(q.url, 'https://x'), name = u.pathname.replace('/rest/v1/', ''), P = [...u.searchParams];
  const out = (st, j) => setTimeout(() => { s.writeHead(st, { ...H, 'content-type': 'application/json' }); s.end(st === 204 ? '' : JSON.stringify(j === undefined ? null : j)); }, q.method === 'GET' ? 0 : RESPLAG);
  const c = await pool.connect();
  let rows = [];
  try {
    await c.query('begin');
    await c.query('set local role anon');
    let res, st = 200;
    const a = [], pref = q.headers.prefer || '', rep = /return=representation/.test(pref);
    const sel = u.searchParams.get('select'), cols = !sel || sel === '*' ? '*' : sel.split(',').map(id).join(',');
    if (name.startsWith('rpc/')) {
      const args = b ? JSON.parse(b) : {}, ks = Object.keys(args), fn = id(name.slice(4)), set = /_cards?$/.test(fn) && fn !== 'delete_card';
      const r = await c.query(`select ${set ? '*' : 'r'} from public.${fn}(${ks.map((k, i) => `${id(k)} => $${i + 1}`).join(',')}) as r`, ks.map((k) => enc(args[k])));
      res = fn === 'list_cards' ? r.rows : fn === 'add_card' ? r.rows[0] : r.rows[0]?.r;
    } else if (q.method === 'GET') {
      const o = u.searchParams.get('order');
      res = (await c.query(`select ${cols} from public.${id(name)}${where(P, a)}${o ? ' order by ' + id(o.split('.')[0]) : ''}`, a)).rows;
      if (/vnd.pgrst.object/.test(q.headers.accept || '')) { if (res.length !== 1) st = 406; res = res[0]; }
    } else if (q.method === 'POST') {
      const j = JSON.parse(b), row = Array.isArray(j) ? j[0] : j, ks = Object.keys(row).map(id), oc = u.searchParams.get('on_conflict') || PK[name].join(',');
      const up = /merge-duplicates/.test(pref) ? ` on conflict (${oc}) do update set ${ks.map((k) => `${k}=excluded.${k}`).join(',')}` : '';
      res = (await c.query(`insert into public.${id(name)}(${ks}) values(${ks.map((_, i) => '$' + (i + 1))})${up} returning ${cols}`, ks.map((k) => enc(row[k])))).rows;
      st = 201;
    } else if (q.method === 'PATCH') {
      const j = JSON.parse(b), set = Object.keys(j).map((k) => { a.push(enc(j[k])); return `${id(k)}=$${a.length}`; });
      res = (await c.query(`update public.${id(name)} set ${set}${where(P, a)} returning ${cols}`, a)).rows;
      if (!rep) st = 204;
    } else if (q.method === 'DELETE') {
      res = (await c.query(`delete from public.${id(name)}${where(P, a)} returning ${cols}`, a)).rows;
      if (!rep) st = 204;
    }
    await c.query('reset role');
    if (q.method !== 'GET') rows = (await c.query('select * from rig.log where tx = pg_current_xact_id() order by id')).rows;
    await c.query('commit');
    out(st, res);
  } catch (e) {
    rows = [];
    await c.query('rollback').catch(() => {});
    if (process.env.V) console.log(q.method, q.url.slice(0, 160), e.message);
    out(e.code === '23505' ? 409 : 400, { code: e.code, message: e.message });
  } finally { c.release(); }
  send(rows);
});
const wss = new WebSocketServer({ server: srv });
let bid = 1;
wss.on('connection', (w) => {
  w.ch = new Map();
  socks.add(w);
  w.on('close', () => socks.delete(w));
  w.on('message', (m) => {
    const [jr, ref, topic, ev, p] = JSON.parse(m);
    const ok = (r) => w.send(JSON.stringify([jr, ref, topic, 'phx_reply', { status: 'ok', response: r }]));
    if (ev === 'phx_join') {
      const bs = (p.config.postgres_changes || []).map((x) => ({ ...x, id: bid++ }));
      w.ch.set(topic, { ref: jr, b: bs });
      ok({ postgres_changes: bs });
    } else if (ev === 'phx_leave') { w.ch.delete(topic); ok({}); } else ok({});
  });
});
srv.listen(+process.env.PORT || 8443, () => console.log('up'));
