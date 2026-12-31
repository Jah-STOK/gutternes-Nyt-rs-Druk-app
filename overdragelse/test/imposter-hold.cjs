// Det hemmelige ord i Imposter vises kun, mens fingeren er på feltet. Rigtig berøring (touch), 3 telefoner, ca. 20 s.
// Kun mod den lokale kopi, fordi testen skriver direkte i rummet: se lokal/README.md.
if (!/lokal\/pre\.cjs/.test(process.env.NODE_OPTIONS || '')) throw new Error('STOP: kør testen med lokal/pre.cjs');
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const DB = 'https://mnjwiwrlihgxokxszfyz.supabase.co/rest/v1/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const rest = async (method, path, body) => {
  const r = await fetch(DB + path, { method, headers: { apikey: 'k', 'content-type': 'application/json', prefer: (method === 'POST' ? 'resolution=merge-duplicates,' : '') + 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); return t ? JSON.parse(t) : null;
};
(async () => {
  const b = await chromium.launch(), ps = [], errs = []; let code;
  for (const n of ['Anna', 'Bo', 'Carl']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })).newPage();
    p.on('pageerror', (e) => errs.push(e.message)); await p.goto(URL); await p.fill('input[placeholder="Dit navn"]', n);
    if (!code) { await p.click('button:text-is("Opret spil")'); code = (await (await p.waitForSelector('.code')).textContent()).trim(); }
    else { await p.fill('.code-input', code); await p.click('button:text-is("Deltag")'); await p.waitForSelector('.code'); }
    p.id = await p.evaluate(() => localStorage.getItem('gn_player_id')); ps.push(p);
  }
  const [, B, C] = ps, cdp = await B.context().newCDPSession(B);
  const change = async (f) => { const s = (await rest('GET', `rooms?code=eq.${code}&select=state`))[0].state; const n = { ...s, ...f(s), seq: (s.seq || 0) + 1 }; await rest('PATCH', `rooms?code=eq.${code}`, { state: n }); await sleep(700); return n.round; };
  const imposter = () => change((s) => ({ phase: 'imposter', round: s.round + 1, current: undefined, game: undefined, result: undefined, imposter: { category: 'Mad', word: 'TESTORD', imposterIds: [C.id], revealed: false } }));
  const klar = async (on, round) => { on ? await rest('POST', 'ready?on_conflict=room_code,round,player_id', { room_code: code, round, player_id: C.id }) : await rest('DELETE', `ready?room_code=eq.${code}&round=eq.${round}&player_id=eq.${C.id}`); await sleep(500); };
  const shown = () => B.evaluate(() => /TESTORD/.test(document.querySelector('#app').innerText));
  const down = async () => { const x = await B.locator('.hold').boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x.x + 60, y: x.y + 60 }] }); await sleep(100); };
  const up = async (type = 'touchEnd') => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [] }); await sleep(150); };

  let round = await imposter();
  check('ordet er skjult fra start', !(await shown()));
  await down(); check('ordet vises, mens fingeren er nede', await shown());
  await up(); check('ordet skjules, når fingeren slippes', !(await shown()));

  // Safari sender ikke "finger løftet" videre, hvis feltet er skiftet ud under fingeren. Derfor må det ikke skiftes ud.
  await down(); await B.evaluate(() => { window.__felt = document.querySelector('.hold'); });
  await klar(true, round);
  check('feltet under fingeren bliver siddende, når en anden trykker Klar', await B.evaluate(() => window.__felt.isConnected));
  check('ordet kan stadig læses imens', await shown());
  await up(); check('ordet skjules, når fingeren slippes bagefter', !(await shown()));
  await sleep(200); check('den andens Klar vises, når fingeren er løftet', /1\/3/.test(await B.textContent('.ready-count')), await B.textContent('.ready-count'));

  await down(); await up('touchCancel'); check('ordet skjules, når telefonen afbryder berøringen', !(await shown()));

  await down(); await B.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('ordet skjules, når man skifter væk fra spillet', !(await shown()));
  await B.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await up();

  // Afstemningen starter under fingeren, og "finger løftet" når aldrig frem: næste runde må ikke starte med ordet fremme.
  await B.evaluate(() => { for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'pointerout', 'touchend', 'touchcancel', 'lostpointercapture']) window.addEventListener(t, (e) => { if (window.__tabt) e.stopImmediatePropagation(); }, true); });
  round = await imposter(); await down(); await B.evaluate(() => { window.__tabt = true; });
  await change((s) => ({ round: s.round + 1, imposter: { ...s.imposter, voting: true } })); await up();
  await imposter(); check('næste runde starter med ordet skjult, selv om slippet gik tabt', !(await shown()));
  check('ingen fejl i konsollen', !errs.length, errs.join(' | '));
  await b.close(); console.log(bad ? `FEJL: ${bad}` : 'ALT OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
