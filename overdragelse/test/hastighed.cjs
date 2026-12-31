// Måler, hvor hurtigt spillet føles med mange telefoner: fra sidste "Klar" til alle har næste kort, fra et tryk på et navn
// til det er markeret, og hvor mange læsninger databasen får. Kun mod den lokale kopi: se lokal/README.md.
// node overdragelse/test/hastighed.cjs [adresse] [antal telefoner] [antal runder]
if (!/lokal\/pre\.cjs/.test(process.env.NODE_OPTIONS || '')) throw new Error('STOP: kør testen med lokal/pre.cjs');
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/', N = +process.argv[3] || 15, WAVES = +process.argv[4] || 10;
const DB = 'https://mnjwiwrlihgxokxszfyz.supabase.co/rest/v1/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const line = (name, a) => console.log(name.padEnd(46), 'midt', mid(a), 'ms, værst', Math.max(...a), 'ms');
const rest = async (method, path, body) => {
  const r = await fetch(DB + path, { method, headers: { apikey: 'k', 'content-type': 'application/json', prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); return t ? JSON.parse(t) : null;
};
(async () => {
  const b = await chromium.launch(), ps = [], errs = [];
  let code, gets = 0;
  for (let i = 0; i < N; i++) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 664 } })).newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('request', (r) => { if (r.method() === 'GET' && r.url().includes('/rest/v1/')) gets++; });
    await p.goto(URL); await p.fill('input[placeholder="Dit navn"]', 'Spiller ' + (i + 1));
    if (!code) { await p.click('button:text-is("Opret spil")'); code = (await (await p.waitForSelector('.code')).textContent()).trim(); }
    else { await p.fill('.code-input', code); await p.click('button:text-is("Deltag")'); await p.waitForSelector('.code'); }
    ps.push(p);
  }
  let round = 0;
  const card = async (type) => {
    const s = (await rest('GET', `rooms?code=eq.${code}&select=state`))[0].state;
    round = s.round + 1;
    await rest('PATCH', `rooms?code=eq.${code}`, { state: { ...s, seq: (s.seq || 0) + 1, phase: 'card', round, cards: 1, lastAutoCard: 1, settings: { ...s.settings, autoChance: 0, imposterChance: 0 },
      current: { card: { id: 'x-1', type, text: 'Runde ' + round }, text: 'Runde ' + round, targets: [] }, game: undefined, result: undefined, imposter: undefined } });
    await Promise.all(ps.map((p) => p.waitForFunction((t) => document.querySelector('.card-text')?.textContent.includes(t), 'Runde ' + round)));
  };
  const all = [], first = [], picks = [], reads = [];
  for (let w = 0; w < WAVES; w++) {
    await card('aldrig'); await sleep(1500);
    const seen = ps.map((p) => p.evaluate((t) => new Promise((ok) => {
      const o = new MutationObserver(() => { const c = document.querySelector('.card-text'); if (!c || !c.textContent.includes(t)) { o.disconnect(); ok(Date.now()); } });
      o.observe(document.querySelector('#app'), { childList: true, subtree: true });
    }), 'Runde ' + round));
    const last = (w * 4) % N, order = ps.map((_, i) => i).filter((i) => i !== last);
    const g0 = gets;
    for (const i of order) { void ps[i].evaluate(() => document.querySelector('.ready-btn').click()); await sleep(180); }
    const t0 = await ps[last].evaluate(() => { const t = Date.now(); document.querySelector('.ready-btn').click(); return t; });
    const t = (await Promise.all(seen)).map((x) => x - t0);
    first.push(Math.min(...t)); all.push(Math.max(...t));
    await sleep(1500); reads.push(gets - g0);
  }
  for (let w = 0; w < 5; w++) {
    await card('mest'); await sleep(700);
    picks.push(...await Promise.all(ps.slice(1, 6).map((p) => p.evaluate(() => new Promise((ok) => {
      const t = performance.now(), look = () => (document.querySelector('.chip.sel') ? ok(Math.round(performance.now() - t)) : setTimeout(look, 4));
      document.querySelectorAll('button.chip')[2].click(); look();
    })))));
  }
  line('sidste Klar til første telefon er videre', first); line('sidste Klar til alle telefoner er videre', all);
  line('tryk på et navn til det er markeret', picks); console.log('læsninger pr. runde'.padEnd(46), 'midt', mid(reads));
  console.log('fejl i konsollen:', errs.length, [...new Set(errs)].slice(0, 3));
  await b.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
