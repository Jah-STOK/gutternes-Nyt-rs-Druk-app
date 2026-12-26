// Tryk går ikke tabt, Lege-menuen bliver stående, nye kort starter øverst, lange kort kan læses, og nedtællingen kører kun én gang. Ca. 45 s.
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
const LONG = 'Fortæl om en gang, hvor du kom til at sige noget helt forkert til en, du kendte godt, og hvad der skete lige bagefter. Gruppen stemmer om det pinligste, og taberen drikker 3 tår.';

async function game(b) {
  const errs = [], ps = []; let code;
  for (const n of ['Anna', 'Bo', 'Carl']) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 664 } })).newPage();
    p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL); await p.fill('input[placeholder="Dit navn"]', n);
    if (!code) { await p.click('button:text-is("Opret spil")'); code = (await (await p.waitForSelector('.code')).textContent()).trim(); }
    else { await p.fill('.code-input', code); await p.click('button:text-is("Deltag")'); await p.waitForSelector('.code'); }
    p.id = await p.evaluate(() => localStorage.getItem('gn_player_id')); ps.push(p);
  }
  const [A, B, C] = ps;
  const state = async () => (await rest('GET', `rooms?code=eq.${code}&select=state`))[0].state;
  const card = async (type, text, targets = []) => {
    const s = await state();
    await rest('PATCH', `rooms?code=eq.${code}`, { state: { ...s, seq: (s.seq || 0) + 1, phase: 'card', round: s.round + 1, cards: (s.cards || 0) + 1, current: { card: { id: 'x-1', type, text }, text, targets }, game: undefined, result: undefined } });
    await sleep(900);
    return s.round + 1;
  };
  const klar = async (p) => (await rest('GET', `ready?room_code=eq.${code}&select=player_id,round`)).filter((r) => r.player_id === p.id).map((r) => r.round);

  let round = await card('aldrig', 'Test');
  const box = await B.locator('.ready-btn').boundingBox();
  await B.mouse.move(box.x + 100, box.y + 20); await B.mouse.down();
  await rest('POST', 'ready?on_conflict=room_code,round,player_id', { room_code: code, round, player_id: C.id }); // C trykker imens
  await sleep(350); await B.mouse.up(); await sleep(500);
  check('trykket tæller, selv om en anden trykker imens', (await klar(B)).includes(round));

  round = await card('aldrig', 'Test 2');
  const b2 = await B.locator('.ready-btn').boundingBox();
  await B.mouse.move(b2.x + 100, b2.y + 20); await B.mouse.down();
  round = await card('aldrig', 'Test 3'); await B.mouse.up(); await sleep(400);
  check('et tryk på det gamle kort tæller ikke på det nye', !(await klar(B)).includes(round));

  await A.click('.host-bar-row button:has-text("Lege")'); await sleep(200);
  await A.evaluate(() => { document.querySelector('.sheet').scrollTop = 500; });
  await B.click('.ready-btn'); await sleep(700);
  check('Lege-menuen bliver stående, når en gæst trykker', (await A.evaluate(() => document.querySelector('.sheet').scrollTop)) === 500);
  await A.click('.sheet-x');

  round = await card('aldrig', 'Test 4');
  await B.route('**/rest/v1/ready**', async (x) => { await sleep(1000); await x.continue(); });
  await B.click('.ready-btn'); await sleep(200);
  check('Klar vises med det samme på langsomt net', /Venter/.test(await B.textContent('.ready-btn')));
  await sleep(950); await B.click('.ready-btn'); await sleep(3000);
  check('et utålmodigt ekstra tryk fortryder ikke Klar', /Venter/.test(await B.textContent('.ready-btn')) && (await klar(B)).includes(round));
  await B.click('.ready-btn'); await sleep(2800);
  check('Klar kan stadig fortrydes', !(await klar(B)).includes(round));

  await B.setViewportSize({ width: 320, height: 420 }); await B.evaluate(() => window.scrollTo(0, 300));
  const before = await B.evaluate(() => window.scrollY); await card('udfordring', LONG, [B.id]);
  check('et nyt kort starter øverst', before > 0 && (await B.evaluate(() => window.scrollY)) === 0, `før: ${before}`);
  await B.setViewportSize({ width: 390, height: 664 }); await sleep(200);
  const hidden = await B.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.card-text')); return Math.round(r.getBoundingClientRect().bottom - document.querySelector('.ready-btn').getBoundingClientRect().top); });
  check('hele teksten på et langt kort er over Klar', hidden <= 0, `${hidden} px`);
  check('ingen fejl i konsollen', !errs.length, errs.join(' | '));
}

async function midnight(b) {
  const start = Date.parse('2026-12-31T23:59:44+01:00'), ny = Date.parse('2027-01-01T00:00:00+01:00');
  const p = await (await b.newContext({ timezoneId: 'Europe/Copenhagen', viewport: { width: 390, height: 844 } })).newPage();
  let t0, slow = false; const now = () => start + Date.now() - t0;
  await p.clock.install({ time: start }); t0 = Date.now();
  await p.route('**/rpc/touch_player', async (x) => { // svaret er 9 sekunder undervejs
    const v = new Date(now()).toISOString(); if (slow) await sleep(9000);
    await x.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(v) }).catch(() => {});
  });
  await p.goto(URL); await p.fill('input[placeholder="Dit navn"]', 'Solo');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent === 'Opret spil').click()); await p.waitForSelector('.code');
  while (now() < ny - 8000) await sleep(50);
  slow = true; await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  let last, times = 0, after = [];
  while (now() < ny + 8000) {
    const v = await p.evaluate(() => document.querySelector('.ny-big')?.textContent);
    if (v !== last) { if (/GODT/.test(v || '')) times++; else if (times) after.push(v); last = v; }
    await sleep(100);
  }
  check('nedtællingen kører kun én gang, selv med langsomt net ved midnat', times === 1 && !after.length, `GODT NYTÅR ${times} gang(e) ${after}`);
}

(async () => {
  const b = await chromium.launch();
  await Promise.all([game(b), midnight(b)]);
  await b.close();
  console.log(bad ? `FEJL: ${bad}` : 'ALT OK');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
