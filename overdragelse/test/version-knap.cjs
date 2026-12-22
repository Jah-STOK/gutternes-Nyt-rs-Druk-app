require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright'); const U = process.argv[2] || 'http://localhost:4173/gutternes-Nyt-rs-Druk-app/'; const out = __dirname + '/out/';
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
 await p.goto(U); await p.waitForTimeout(1500); console.log('tekst:', await p.textContent('.version'), '| knap:', await p.locator('.update-btn').count());
 let newer = true; await p.route('**/version.json*', r => newer ? r.fulfill({ json: { built: '2030-01-01T00:00:00Z' } }) : r.continue());
 await p.fill('input[placeholder="Dit navn"]', 'Halvt nav'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(700);
 console.log('ny udgave ved genåbning:', await p.textContent('.update-btn'), '| navn bevaret:', await p.inputValue('input[placeholder="Dit navn"]')); await p.screenshot({ path: out + 'ver.png', fullPage: true });
 newer = false; await Promise.all([p.waitForNavigation(), p.click('.update-btn')]); await p.waitForTimeout(1200); console.log('efter opdater, knap:', await p.locator('.update-btn').count(), 'fejl:', errs); await b.close(); })();
