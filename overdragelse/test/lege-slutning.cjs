require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright'); const BASE = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const SB = 'https://mnjwiwrlihgxokxszfyz.supabase.co', KEY = 'sb_publishable_-iIU4ik6pcZduist3C6wsw_aHy2Fy0V';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FIN = { quiz: g => ({ ...g, qIndex: g.questionIds.length - 1 }), kongen: g => ({ ...g, kings: 4 }), drikhvis: g => ({ ...g, idx: g.ids.length, stage: 'done' }), flipcup: g => ({ ...g, stage: 'done', winner: 'A' }), tosandheder: null, forsaet: null,
  rodsort: null };
const LABEL = { quiz: /^NytårsquizFra/, kongen: /^Kongens bægerFra/, drikhvis: /^Drik hvis…Fra/, flipcup: /^Flip the cupFra/, tosandheder: /^To sandheder og en løgnFra/, forsaet: /^NytårsforsætFra/, rodsort: /^Rød eller sortFra/ };
(async () => { const b = await chromium.launch();
  const one = async (kinds) => { const page = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 120))); page.on('dialog', d => d.accept());
    await page.addInitScript(() => { localStorage.setItem('gn_test_speed', 'Hurtig'); localStorage.setItem('gn_test_count', '4'); });
    await page.goto(BASE + 'test.html'); await sleep(2500);
    const f = n => page.frames().find(x => new RegExp('seat=' + n + '$').test(x.url()));
    const click = re => f(1).evaluate(s => { const x = [...document.querySelectorAll('button')].find(q => new RegExp(s).test(q.textContent.trim()) && !q.disabled); x?.click(); return !!x; }, re.source);
    const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(250); } return false; };
    await f(1).fill('input[placeholder="Dit navn"]', 'Test'); await click(/^Opret spil$/); await until(() => f(1).evaluate(() => /^4\//.test(document.querySelector('.count')?.textContent ?? '')), 15000);
    const code = (await f(1).textContent('.code')).trim(); await click(/^Start$/); await sleep(2000);
    const rest = (m, body) => page.evaluate(async ([SB, KEY, m, c, body]) => (await (await fetch(`${SB}/rest/v1/rooms?code=eq.${c}&select=state`, { method: m, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body && JSON.stringify(body) })).json())[0].state, [SB, KEY, m, code, body]);
    const auto1 = async on => { const b1 = page.locator('.phone:first-child .bar button').first(); if (((await b1.getAttribute('aria-pressed')) === 'true') !== on) await b1.click(); };
    const last = n => f(n).evaluate(() => { const b = document.querySelector('.next-bar .ready-btn'); if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.textContent, seen: r.bottom <= innerHeight + 1 && r.top > 0 }; });
    for (const k of kinds) {
      await page.click('text=Stop alle bots');
      if (!await until(() => click(LABEL[k]), 10000)) { console.log(k, 'IKKE STARTET'); continue; } await sleep(1200);
      if (FIN[k]) { const s = await rest('GET'); await rest('PATCH', { state: { ...s, round: s.round + 1, game: FIN[k](s.game) } }); await sleep(800); }
      if (k === 'quiz' || !FIN[k]) { await page.click('text=Autopilot på alle bots'); await auto1(true); }
      // stop the bots the moment the last screen shows, then look at it
      const got = await until(() => last(2), k === 'quiz' ? 20000 : 50000); await page.click('text=Stop alle bots'); await sleep(700);
      const v = await Promise.all([1, 2, 3, 4].map(last)); await page.screenshot({ path: `${__dirname}/out/last-${k}.png` });
      const r0 = (await rest('GET')); 
      await page.click('text=Autopilot på alle bots'); await sleep(3500); const waits = (await rest('GET')).round === r0.round && !!(await last(1));
      await click(/^Videre ✓$/); const on = await until(async () => (await rest('GET')).phase !== 'game', 6000);
      console.log(k.padEnd(12), 'slutskærm:', got, '| knap synlig:', v.map(x => x ? x.seen : '-').join(','), '| venter på mig:', waits, '| går videre når alle har trykket:', on);
    }
    await click(/^Afslut spillet/); await sleep(4500); console.log('fejl:', JSON.stringify([...new Set(errs)].slice(0, 3))); };
  await Promise.all([one(['quiz', 'kongen', 'drikhvis']), one(['flipcup', 'tosandheder', 'rodsort']), one(['forsaet'])]); await b.close(); })().catch(e => { console.log('FATAL', e.message); process.exit(1); });
