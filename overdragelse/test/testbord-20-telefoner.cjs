require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright');
const URL = (process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/') + 'test.html', N = Number(process.argv[3] || 20), ONLY = process.argv[4];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('page: ' + e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  page.on('dialog', d => d.accept());
  await page.addInitScript(n => { localStorage.setItem('gn_test_speed', 'Hurtig'); localStorage.setItem('gn_test_count', String(n)); }, N);
  await page.goto(URL);
  const f = n => page.frames().find(x => new RegExp('seat=' + n + '$').test(x.url()));
  await sleep(4000);
  await f(1).fill('input[placeholder="Dit navn"]', 'Test'); await f(1).click('button:text-is("Opret spil")'); await f(1).waitForSelector('.code');
  const t0 = Date.now(); let cnt;
  while (Date.now() - t0 < 60000) { cnt = await f(1).evaluate(() => document.querySelector('.count')?.textContent); if (cnt?.startsWith(N + '/')) break; await sleep(500); }
  console.log('lobby', cnt, 'after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await page.screenshot({ path: __dirname + '/out/tb-lobby.png' });
  await f(1).evaluate(() => [...document.querySelectorAll('button.big')].find(x => x.textContent.trim() === 'Start').click());
  await sleep(3000);
  await page.click('.phone:first-child .bar button >> nth=0');
  await page.evaluate(() => { window.__log = {}; setInterval(() => document.querySelectorAll('.status').forEach(s => { const t = s.textContent.replace(/"[^"]*"/, m => /Klar|Træk|Næste|Afsl|Start|Til/.test(m) ? m : '"…"').replace(/\(\d+ ms\)/, ''); if (s.__l !== s.textContent) { s.__l = s.textContent; window.__log[t] = (window.__log[t] || 0) + 1; } }), 80); });
  const seen = async (label, secs) => {
    await page.evaluate(() => { window.__log = {}; }); const views = new Set();
    for (let i = 0; i < secs; i++) { await sleep(1000); views.add(await f(1).evaluate(() => (document.querySelector('main')?.innerText || '').replace(/⏳[^\n]*\n/, '').replace(/\s+/g, ' ').replace(/\d+ s\b/g,'').slice(8, 90))); }
    const log = await page.evaluate(() => window.__log); delete log['Venter…'];
    console.log(`\n== ${label}: ${views.size} skærme\n  bots:`, JSON.stringify(log), '\n  ', [...views].slice(0, 4).join('\n   ')); };
  await seen('almindelige kort', 15);
  // An Imposter round has no "Lege" menu: wait for a card, or no game would be tested at all.
  let games = [];
  for (let i = 0; i < 120 && !games.length; i++) { games = await f(1).evaluate(() => [...document.querySelectorAll('.game-row strong')].map(x => x.textContent)); if (!games.length) await sleep(500); }
  let skipped = games.length ? 0 : 1;
  console.log('games:', games.join(', '));
  for (const g of games) {
    if (ONLY && !new RegExp(ONLY, 'i').test(g)) continue;
    let ok = false;
    for (let i = 0; i < 20 && !ok; i++) {
      ok = await f(1).evaluate(g => { const r = [...document.querySelectorAll('.game-row')].find(x => x.querySelector('strong').textContent === g); if (r && !r.disabled) { r.click(); return true; }
        const back = [...document.querySelectorAll('button')].find(x => /Tilbage til kort/.test(x.textContent) && !x.disabled); back?.click(); return false; }, g);
      if (!ok) await sleep(700);
    }
    if (!ok) skipped++;
    await sleep(500); await seen(g + (ok ? '' : ' KUNNE IKKE STARTES'), /Flip/.test(g) ? 25 : 12);
    if (/Flip/.test(g)) await page.screenshot({ path: __dirname + '/out/tb-game.png' });
  }
  console.log('MELDT:', await page.textContent('.badge'), await page.$$eval('.reports li', a => a.map(x => x.textContent)));
  console.log('\nerrors:', errs.length, [...new Set(errs)].slice(0, 6));
  await page.click('.phone:first-child .bar button >> nth=0');
  await f(1).evaluate(() => [...document.querySelectorAll('button')].find(x => /Afslut spillet/.test(x.textContent))?.click());
  await sleep(6000);
  console.log('after end, start screens:', (await Promise.all(page.frames().filter(x => /seat=/.test(x.url())).map(x => x.evaluate(() => !!document.querySelector('input[placeholder="Rumkode"]'))))).filter(Boolean).length, 'of', N);
  await b.close();
  if (skipped) { console.log('FEJL: ikke alle lege blev prøvet'); process.exit(1); }
})().catch(e => { console.log('FATAL', e.message); process.exit(1); });
