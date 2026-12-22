require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const SB = 'https://mnjwiwrlihgxokxszfyz.supabase.co', KEY = 'sb_publishable_-iIU4ik6pcZduist3C6wsw_aHy2Fy0V';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (name) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(name + ': ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push(name + ' console: ' + m.text().slice(0, 160)));
    page.on('dialog', d => d.accept()); await page.goto(URL); return { name, ctx, page }; };
  const rest = (p, method, path, body) => p.evaluate(async ([SB, KEY, method, path, body]) => { const r = await fetch(SB + '/rest/v1/' + path, { method, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, t: await r.text() }; }, [SB, KEY, method, path, body]);
  const h = await mk('Hostrup'); await h.page.fill('input[placeholder="Dit navn"]', h.name); await h.page.click('button:text-is("Opret spil")'); await h.page.waitForSelector('.code');
  const code = (await h.page.textContent('.code')).trim(); console.log('ROOM', code);
  const g = []; for (const n of ['Gustav', 'Birgitte']) { const o = await mk(n); await o.page.fill('input[placeholder="Dit navn"]', n); await o.page.fill('input[placeholder="Rumkode"]', code); await o.page.click('button:text-is("Deltag")'); await o.page.waitForSelector('.code', { timeout: 20000 }); g.push(o); }
  const room = async () => JSON.parse((await rest(g[0].page, 'GET', `rooms?code=eq.${code}&select=host_id`)).t)[0];
  const players = JSON.parse((await rest(g[0].page, 'GET', `players?room_code=eq.${code}&select=id,name`)).t);
  const hostId = (await room()).host_id;
  // a guest tries to grab host directly → must be refused
  const me = players.find(p => p.name === 'Gustav').id;
  const direct = await rest(g[0].page, 'PATCH', `rooms?code=eq.${code}`, { host_id: me });
  console.log('direct host change refused:', direct.s >= 400, direct.s);
  // host's claim while host is present → must be refused
  const early = await g[0].page.evaluate(async ([SB, KEY, code, me, old]) => (await (await fetch(SB + '/rest/v1/rpc/claim_host', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code, p_player: me, p_old_host: old }) })).json()), [SB, KEY, code, me, hostId]);
  console.log('claim while host present refused:', early === false);
  const t0 = Date.now(); await h.ctx.close(); console.log('host closed the app');
  let newHost = null;
  while (Date.now() - t0 < 60000) { const r = await room(); if (r.host_id !== hostId) { newHost = r.host_id; break; } await sleep(500); }
  const who = players.find(p => p.id === newHost)?.name;
  console.log('new host:', who, 'after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await sleep(3000);
  const ui = await Promise.all(g.map(o => o.page.evaluate(() => ({ hostBar: !!document.querySelector('.host-bar, .start-btn, button.primary'), away: /Værten er væk/.test(document.body.innerText) }))));
  console.log('guest UIs:', JSON.stringify(ui));
  for (const o of g) await rest(o.page, 'DELETE', `players?room_code=eq.${code}&name=eq.${o.name}`);
  console.log('errors:', errs.length ? errs : 'none');
  await b.close();
})();
