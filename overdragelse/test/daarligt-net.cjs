// Skærmen holdes tændt, et hængende kald fryser ikke spillet, dansk fejltekst, siden venter ikke på Google. Ca. 45 s.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
(async () => {
  const b = await chromium.launch(); const errs = []; const outside = [];
  const phone = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(() => {
      const locks = []; window.__held = () => locks.filter((l) => !l.released).length;
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { const l = { released: false, release: async () => { l.released = true; } }; locks.push(l); return l; } } });
      window.__vis = (v) => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); if (v === 'hidden') locks.forEach((l) => l.release()); document.dispatchEvent(new Event('visibilitychange')); };
    });
    const p = await c.newPage();
    p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => errs.push(e.message));
    p.on('request', (r) => { if (/fonts\.g/.test(r.url())) outside.push(r.url()); });
    await p.route(/fonts\.(googleapis|gstatic)/, () => {}); // Google svarer aldrig
    return p;
  };
  const A = await phone(), B = await phone();
  await Promise.all([A, B].map((p) => p.goto(URL, { waitUntil: 'commit' })));
  const shown = await A.waitForSelector('main.start', { timeout: 5000 }).then(() => true, () => false);
  check('forsiden vises uden Google', shown && !outside.length);
  if (!shown) process.exit(1);
  check('skrifttyperne er med', await A.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')); }).then((l) => l.includes('Fredoka') && l.includes('Nunito')));
  await A.fill('input[placeholder="Dit navn"]', 'Anna'); await A.click('button:text-is("Opret spil")');
  const code = (await (await A.waitForSelector('.code')).textContent()).trim();
  await B.fill('input[placeholder="Dit navn"]', 'Bo'); await B.fill('.code-input', code); await B.click('button:text-is("Deltag")');
  await A.waitForFunction(() => /2\/20/.test(document.body.innerText));
  await A.evaluate(() => __vis('hidden')); await sleep(300); await A.evaluate(() => __vis('visible')); await sleep(500);
  check('skærmen holdes tændt efter skift væk og tilbage', (await A.evaluate(() => __held())) === 1);
  await A.click('button.big:has-text("Start")'); await B.waitForSelector('.card');

  let reads = 0; let first = 0; let next = 0;
  await B.route(/rest\/v1\/rooms.*select=host_id/, (r) => { reads++; if (reads === 1) { first = Date.now(); return; } next ||= Date.now(); return r.continue(); });
  for (let i = 0; i < 20 && !next; i++) await sleep(1000);
  check('spillet henter videre efter et hængende kald', !!next, next ? `efter ${((next - first) / 1000).toFixed(1)} s` : '');
  await B.unroute(/rest\/v1\/rooms.*select=host_id/);

  // Kortet er tilfældigt: ved "Del ud" har Bo ingen knap, før værten går videre.
  for (let i = 0; i < 5 && !(await B.$('.ready-btn')); i++) { await A.click('.force-btn'); await sleep(1500); }
  await B.context().setOffline(true);
  await B.evaluate(() => document.querySelector('.ready-btn')?.click());
  const toast = await B.waitForSelector('.toast', { timeout: 9000 }).then((t) => t.textContent(), () => 'ingen besked');
  check('dansk besked uden net', /Ingen forbindelse/.test(toast), toast);
  await B.context().setOffline(false);

  await A.click('.menu-btn'); await A.click('.end-btn'); await sleep(4500);
  check('ingen programfejl', !errs.length, errs.join(' | '));
  await b.close(); console.log(bad ? `${bad} FEJL` : 'ALT OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FATAL', e.message); process.exit(1); });
