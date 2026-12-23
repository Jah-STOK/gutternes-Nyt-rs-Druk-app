// Bots play on autopilot while phones reload, vanish and come back. A screen that stands still for 25 s is a problem.
const { chromium } = require('playwright'); const { Pool } = require('/tmp/rig/node_modules/pg');
const N = 6, SECS = +process.argv[2] || 100, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = new Pool({ host: '/tmp', port: 5499, user: 'postgres', database: 'postgres', max: 2 });
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(); const errs = {};
  const err = (m) => { errs[m] = (errs[m] || 0) + 1; };
  page.on('pageerror', (e) => err('PAGE ' + e.message)); page.on('console', (m) => m.type() === 'error' && err(m.text().slice(0, 140))); page.on('dialog', (d) => d.accept());
  await page.addInitScript((n) => { localStorage.setItem('gn_test_speed', 'Hurtig'); localStorage.setItem('gn_test_count', String(n)); }, N);
  await page.goto('http://localhost:5183/gutternes-Nyt-rs-Druk-app/test.html'); await sleep(3000);
  const f = (n) => page.frames().find((x) => new RegExp('seat=' + n + '$').test(x.url()));
  await f(1).fill('input[placeholder="Dit navn"]', 'Vaert'); await f(1).click('button:text-is("Opret spil")'); await f(1).waitForSelector('.code', { timeout: 15000 });
  const code = (await f(1).textContent('.code')).trim();
  const st = async () => (await db.query('select state,host_id from rooms where code=$1', [code])).rows[0];
  await db.query(`update rooms set state = state || '{"settings":{"autoChance":0.6,"imposterChance":0.25},"seq":1}' where code=$1`, [code]);
  for (let i = 0; i < 40 && !(await f(1).evaluate((n) => document.querySelector('.count')?.textContent.startsWith(n + '/'), N)); i++) await sleep(500);
  await f(1).click('button.big:text-is("Start")', { force: true }).catch(async () => f(1).evaluate(() => [...document.querySelectorAll('button.big')].find((x) => x.textContent.trim() === 'Start').click()));
  await page.click('.phone:first-child .bar button >> nth=0');
  const seen = {}, stalls = []; let key = '', at = Date.now(), skips = 0, warp = Date.now(), last = null; const t0 = Date.now(); const events = [];
  while (Date.now() - t0 < SECS * 1000) {
    await sleep(500); const r = await st(); if (!r) { stalls.push('ROOM GONE'); break; }
    const s = r.state, g = s.game; last = s;
    const what = s.phase === 'game' ? g.kind : s.phase === 'card' ? s.current?.card.type : s.phase; seen[what] = (seen[what] || 0) + 1;
    const k = s.seq + ''; if (k !== key) { key = k; at = Date.now(); }
    const idle = Date.now() - at;
    if (idle > 8000 && idle % 3000 < 600) { // a real host would now use the way out on screen
      const hit = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => f(n)?.evaluate(() => { const x = [...document.querySelectorAll('button')].find((q) => /^(Spring over|Vis nu|Afslør nu|Gæt nu|Gå videre nu|Del tilfældigt|Til afstemning nu|Tilbage til kort)/.test(q.textContent.trim()) && !q.disabled); x?.click(); return x?.textContent; }).catch(() => null)));
      if (hit.some(Boolean)) { skips++; events.push(`${what}: ${hit.filter(Boolean)[0]}`); }
    }
    if (idle > 25000) { stalls.push(`${what} ${JSON.stringify(g || s.current || s.imposter).slice(0, 300)}`); await page.screenshot({ path: `${__dirname}/../out/stop${stalls.length}.png` }); at = Date.now(); }
    if (Date.now() - warp > 4500) { warp = Date.now();
      const n = 2 + Math.floor(Math.random() * (N - 1)), kind = Math.random();
      if (kind < 0.5) { events.push('reload ' + n); await f(n)?.evaluate(() => location.reload()).catch(() => {}); }
      else { const id = await f(n)?.evaluate(() => Object.entries(localStorage).filter(([k]) => /gn_player_id/.test(k)).map((x) => x.join('='))).catch(() => null);
        const mine = id?.find((x) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(x.split('=')[0]))?.split('=')[1];
        if (mine) { events.push('leave ' + n); await db.query('begin').catch(() => {}); await db.query('delete from players where id=$1', [mine]); await db.query('commit').catch(() => {}); } }
    }
  }
  console.log('cards', last?.cards, 'rounds', last?.round, 'seen', JSON.stringify(seen)); console.log('skips', skips, '| stalls', stalls.length, stalls.join('\n  '));
  console.log('events', events.length, events.filter((e) => !/^(reload|leave)/.test(e)).join(' ; ')); console.log('reports', await page.$$eval('.reports li', (a) => a.map((x) => x.textContent.slice(0, 200)))); console.log('errors', errs);
  await b.close(); await db.end();
})().catch((e) => { console.log('FATAL', e.stack); process.exit(1); });
