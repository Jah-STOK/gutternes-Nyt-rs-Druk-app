// Prøver at slette/ændre flere rækker på én gang med den offentlige nøgle – kun i et testrum, den selv laver.
const { randomUUID } = require('crypto');
const SB = 'https://mnjwiwrlihgxokxszfyz.supabase.co/rest/v1/', KEY = 'sb_publishable_-iIU4ik6pcZduist3C6wsw_aHy2Fy0V';
const rest = async (method, path, body) => {
  const r = await fetch(SB + path, { method, headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { ok: r.ok, status: r.status, j };
};
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
(async () => {
  const code = 'Z' + Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');
  const ids = [randomUUID(), randomUUID()];
  const room = `room_code=eq.${code}`;
  await rest('POST', 'rooms', { code, host_id: ids[0], state: { phase: 'lobby', round: 0 } });
  try {
    for (const [i, id] of ids.entries()) {
      check('en spiller kan deltage', (await rest('POST', 'players', { id, room_code: code, name: 'T' + i })).ok);
      check('klar/svar/stemme gemmes', (await rest('POST', 'ready', { room_code: code, round: 1, player_id: id })).ok
        && (await rest('POST', 'answers', { room_code: code, round: 1, player_id: id, value: 'a' })).ok
        && (await rest('POST', 'votes', { room_code: code, round: 1, voter_id: id, target_id: ids[0] })).ok);
    }
    for (const t of ['ready', 'answers', 'votes', 'players']) {
      const patch = t === 'players' ? { closing_at: new Date().toISOString() } : { round: 2 };
      const u = await rest('PATCH', `${t}?${room}`, patch);
      check(`${t}: kan ikke ændre flere på én gang`, !u.ok, u.status);
      const d = await rest('DELETE', `${t}?${room}`);
      check(`${t}: kan ikke slette flere på én gang`, !d.ok && (await rest('GET', `${t}?${room}`)).j.length === 2, d.status);
    }
    const one = await rest('DELETE', `ready?${room}&player_id=eq.${ids[0]}`);
    check('én række kan stadig slettes', one.ok && one.j.length === 1);
    for (const fn of ['cleanup_old_rooms', 'enforce_player_cap', 'rooms_touch', 'rooms_host_guard']) {
      const r = await rest('POST', `rpc/${fn}`, {});
      check(`${fn} kan ikke kaldes udefra`, r.j?.code === '42501' || r.status === 404, `${r.status} ${r.j?.code}`);
    }
  } finally {
    await rest('PATCH', `rooms?code=eq.${code}`, { state: { phase: 'ended', round: 1 } });
    const e = await rest('POST', 'rpc/end_room', { p_code: code, p_player: ids[0] });
    check('værten kan stadig slette rummet med alt i', e.j === true && (await rest('GET', `players?${room}`)).j.length === 0);
  }
  console.log(bad ? `${bad} FEJL` : 'ALT OK'); process.exit(bad ? 1 : 0);
})();
