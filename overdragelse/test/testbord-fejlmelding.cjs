require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright'); const BASE = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/'; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => { const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(); page.on('dialog', d => d.accept());
  await page.addInitScript(() => { localStorage.setItem('gn_test_speed', 'Hurtig'); localStorage.setItem('gn_test_count', '4'); });
  await page.goto(BASE + 'test.html'); await sleep(2500); const f = n => page.frames().find(x => new RegExp('seat=' + n + '$').test(x.url()));
  await f(1).fill('input[placeholder="Dit navn"]', 'Test'); await f(1).click('button:text-is("Opret spil")'); await sleep(6000);
  console.log('før fejl:', await page.textContent('.badge'));
  await f(2).evaluate(() => { setTimeout(() => { throw new Error('SELVTEST kunstig fejl'); }, 0); });
  await f(3).evaluate(() => { const o = document.body.innerText; const d = document.createElement('div'); d.className = 'toast'; d.textContent = 'SELVTEST toast'; document.body.append(d); });
  await page.fill('.note', 'SELVTEST besked fra bruger'); await page.click('text=Meld problem');
  // phone 4 frozen: its screen never updates again
  await f(4).evaluate(() => { const c = document.body.cloneNode(true); document.documentElement.replaceChild(c, document.body); c.insertAdjacentHTML('beforeend', '<p>Kort 0</p>'); });
  await f(1).evaluate(() => [...document.querySelectorAll('button.big')].find(x => x.textContent.trim() === 'Start').click());
  await sleep(17000); (await page.$$eval('.reports li', a => a.map(x => x.textContent))).forEach(x => console.log(' ', x.slice(0, 170)));
  await page.screenshot({ path: __dirname + '/out/faults.png' });
  await f(1).evaluate(() => [...document.querySelectorAll('button')].find(x => /Afslut spillet/.test(x.textContent))?.click()); await sleep(4500); await b.close(); })().catch(e => { console.log('FATAL', e.message); process.exit(1); });
