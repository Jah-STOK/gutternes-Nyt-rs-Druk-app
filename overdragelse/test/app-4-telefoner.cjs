require('fs').mkdirSync(__dirname + '/out', { recursive: true });
const { chromium } = require('playwright');
const fs = require('fs');
const S = __dirname + '/out';
const OUT = S + '/regress.out';
fs.writeFileSync(OUT, '');
const log = (...a) => { const l = a.join(' '); fs.appendFileSync(OUT, l + '\n'); console.log(l); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const SB = 'https://mnjwiwrlihgxokxszfyz.supabase.co', KEY = 'sb_publishable_-iIU4ik6pcZduist3C6wsw_aHy2Fy0V';
const NAMES = ['Hostrup', 'Gustav', 'Birgitte', 'Cecilie'];
const errs = [], results = [];
let code = '';
const CH = { Fra: [0, 0], Sjældent: [0.08, 0.05], Normal: [0.14, 0.08], Ofte: [0.25, 0.15] };
(async () => {
  const browser = await chromium.launch();
  const all = [];
  const INIT = () => {
    window.__hide = () => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
    window.__show = () => { Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
  };
  const mk = async (i) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    const o = { i, name: NAMES[i], page, ctx, alive: true };
    page.on('pageerror', e => errs.push(o.name + ': ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text() + (m.location().url || ''))) errs.push(o.name + ' console: ' + m.text().slice(0, 200)); });
    page.on('dialog', d => d.accept());
    await page.goto(URL);
    all[i] = o; return o;
  };
  const act = () => all.filter(o => o && o.alive);
  const host = () => all[0];
  const rec = (n, ok, msg) => { results.push({ n, ok, msg }); log(`${ok ? 'PASS' : 'FAIL'} ${n}: ${msg}`); };
  const st = o => o.page.evaluate(() => {
    const t = document.body.innerText;
    const k = t.match(/Kort (\d+)/i);
    return {
      kort: k ? +k[1] : null,
      type: (document.querySelector('.card-type')?.textContent || '').trim(),
      text: (document.querySelector('.card')?.innerText || '').replace(/\s+/g, ' ').trim(),
      ready: (document.querySelector('.ready-count')?.textContent || ''),
      readyBtn: !!document.querySelector('.ready-btn'),
      vote: !!document.querySelector('.grid button.pbtn'),
      giv: !!document.querySelector('.giv-send'),
      givRes: [...document.querySelectorAll('.giv-result li')].map(l => l.innerText.replace(/\s+/g, ' ').trim()),
      ended: /Spillet er slut/.test(t),
      start: !!document.querySelector('input[placeholder="Rumkode"]'),
    };
  });
  const states = () => Promise.all(act().map(st));
  const waitAll = async (pred, timeout = 8000, pages = act(), step = 100) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const ss = await Promise.all(pages.map(st));
      if (ss.every(pred)) return Date.now() - t0;
      await sleep(step);
    }
    return -1;
  };
  const rest = (o, method, path, body) => o.page.evaluate(async ([SB, KEY, method, path, body]) => {
    const r = await fetch(SB + '/rest/v1/' + path, { method, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
    return { s: r.status, t: await r.text() };
  }, [SB, KEY, method, path, body]);
  const roomState = async () => { const r = await rest(host(), 'GET', `rooms?code=eq.${code}&select=state`); return JSON.parse(r.t)[0]?.state; };
  const kortAll = async () => (await states()).map(s => s.kort);
  const klarTap = o => o.page.click('.ready-btn', { timeout: 5000 });
  const live = () => act().filter(o => o.page.url());
  // raw DOM tap (a tap on a disabled button is lost, like on a real phone)
  const tap = (o, group, label) => o.page.evaluate(([group, label]) => {
    const seg = group === 'game-row' ? null : document.querySelector(`.auto-seg[aria-label="${group}"]`);
    const b = [...seg.querySelectorAll('button')].find(x => x.textContent.trim() === label);
    const dis = b.disabled; b.click(); return dis;
  }, [group, label]);
  const tapRow = o => o.page.evaluate(() => {
    const b = [...document.querySelectorAll('.auto-row')].find(x => !x.disabled && !/Spicy|Offensive/.test(x.textContent));
    if (!b) return null; const name = b.querySelector('strong').textContent; const was = b.getAttribute('aria-checked'); b.click(); return { name, was };
  });

  const toReady = async () => {
    for (let guard = 0; guard < 40; guard++) {
      await sleep(250);
      const ss = await states();
      if (ss.every(s => s.readyBtn)) return;
      if (ss.some(s => s.giv)) {
        const gi = ss.findIndex(s => s.giv), g = act()[gi];
        stats.giv++;
        const info = await g.page.evaluate(() => ({ n: +(document.querySelector('.card-text')?.innerText.match(/(\d+) tår/) || [0, 0])[1], rows: document.querySelectorAll('.giv-row').length }));
        log(`  GIV: giver=${g.name} sips=${info.n} rows=${info.rows}`);
        const plus = g.page.locator('.giv-row .giv-step[aria-label*="mere"]');
        for (let k = 0; k < info.n; k++) await plus.nth(k % info.rows).click();
        await g.page.click('.giv-send');
        const w = await waitAll(s => s.givRes.length > 0, 10000);
        const ss2 = await states();
        const lists = ss2.map(s => s.givRes.join(' ; '));
        const same = new Set(lists).size === 1;
        const total = ss2[0].givRes.reduce((a, r) => a + (+(r.match(/(\d+) tår$/) || [0, 0])[1]), 0);
        stats.givOk = w >= 0 && same && total === info.n;
        log(`  GIV result after ${w}ms identical=${same} total=${total}/${info.n}`);
        continue;
      }
      if (ss.some(s => s.vote) && ss.every(s => !s.readyBtn)) {
        stats.vote++;
        log(`  VOTE card "${ss[0].text.slice(0, 50)}"`);
        const pp = act();
        await Promise.all(pp.map((o, k) => sleep(k * 120).then(() => o.page.click(`.grid button.pbtn >> nth=${(k + 1 + stats.vote) % pp.length}`))));
        const w = await waitAll(s => s.readyBtn, 10000);
        stats.voteOk = w >= 0; log(`  VOTE result+Klar on all in ${w}ms`);
        continue;
      }
    }
    throw new Error('toReady stuck: ' + JSON.stringify((await states()).map(s => [s.kort, s.type, s.readyBtn, s.vote, s.giv])));
  };
  const stats = { vote: 0, giv: 0 };

  try {
    // ---- setup
    const h0 = await mk(0);
    await h0.page.fill('input[placeholder="Dit navn"]', h0.name);
    await h0.page.click('button:text-is("Opret spil")');
    await h0.page.waitForSelector('.code', { timeout: 15000 });
    code = (await h0.page.textContent('.code')).trim(); log('ROOM', code);
    for (let i = 1; i < 4; i++) {
      const o = await mk(i);
      await o.page.fill('input[placeholder="Dit navn"]', o.name); await o.page.fill('input[placeholder="Rumkode"]', code);
      await o.page.click('button:text-is("Deltag")'); await o.page.waitForSelector('.code', { timeout: 20000 });
    }
    await h0.page.waitForFunction(() => /4\/20/.test(document.body.innerText), null, { timeout: 15000 });
    const LG = 'Hvor ofte lege dukker op', IG = 'Hvor ofte imposter-runder dukker op', DG = 'Drikkeniveau';

    // ---- CHECK 1
    const combos = [
      { lege: 'Fra', imp: 'Fra', lvl: 'Hyggedruk', key: 'hygge', order: ['L', 'I', 'D'] },
      { lege: 'Ofte', imp: 'Sjældent', lvl: 'Dødsdruk', key: 'doed', order: ['L', 'I', 'D'] },
      { lege: 'Sjældent', imp: 'Ofte', lvl: 'Normal', key: 'normal', order: ['D', 'L', 'I'], row: true },
    ];
    let c1ok = true;
    for (let n = 0; n < combos.length; n++) {
      const c = combos[n];
      const before = await roomState();
      const disabled = [];
      let rowInfo = null;
      for (let k = 0; k < c.order.length; k++) {
        const w = c.order[k];
        if (w === 'L') disabled.push(await tap(host(), LG, c.lege));
        if (w === 'I') disabled.push(await tap(host(), IG, c.imp));
        if (w === 'D') disabled.push(await tap(host(), DG, c.lvl));
        if (k === 0) await sleep(300); else await sleep(80);
      }
      if (c.row) { await sleep(80); rowInfo = await tapRow(host()); }
      await sleep(4000);
      const s = await roomState(); const se = s.settings || {};
      const exp = { autoChance: CH[c.lege][0], imposterChance: CH[c.imp][1], level: c.key };
      let ok = se.autoChance === exp.autoChance && se.imposterChance === exp.imposterChance && (se.level ?? 'normal') === exp.level;
      let rowOk = true;
      if (c.row) { const a = (before.settings?.autoGames || null), b = se.autoGames || null; rowOk = JSON.stringify(a) !== JSON.stringify(b); }
      // reflected on host buttons + guests
      const hostSel = await host().page.evaluate(([LG, IG, DG]) => [LG, IG, DG].map(g => document.querySelector(`.auto-seg[aria-label="${g}"] .auto-seg-btn.on`)?.textContent.trim()), [LG, IG, DG]);
      const guests = await Promise.all([1, 2, 3].map(i => all[i].page.evaluate(() => document.querySelector('.auto-sum')?.innerText || '')));
      const expSum = `lege: ${c.lege}, imposter: ${c.imp} · drikkeniveau: ${c.lvl}`;
      const gOk = guests.every(g => g.includes(expSum));
      const hOk = hostSel[0] === c.lege && hostSel[1] === c.imp && hostSel[2] === c.lvl;
      const pass = ok && rowOk && gOk && hOk;
      c1ok = c1ok && pass;
      rec(`1.${n + 1} settings ${c.lege}/${c.imp}/${c.lvl}${c.row ? '+toggle ' + (rowInfo && rowInfo.name) : ''}`, pass, `db=${JSON.stringify(se)} expected=${JSON.stringify(exp)} dbOk=${ok}${c.row ? ` autoGamesChanged=${rowOk}` : ''} hostUi=${JSON.stringify(hostSel)} guestsOk=${gOk} buttonsDisabledAtTap=${JSON.stringify(disabled)}`);
      if (!gOk) log('   guest sums: ' + JSON.stringify(guests));
    }
    // restore: games on again if toggled (toggle again), lege/imposter Fra for card play
    await tapRow(host()); await sleep(600);
    await tap(host(), LG, 'Fra'); await sleep(600); await tap(host(), IG, 'Fra'); await sleep(600);
    await tap(host(), DG, 'Normal'); await sleep(3500);
    log('  settings for card play: ' + JSON.stringify((await roomState()).settings));

    // ---- CHECK 4 (visibility / væk chips) in lobby, while pages are old enough (>25s)
    {
      await sleep(Math.max(0, 28000 - 0));
      const ids = await Promise.all(act().map(o => o.page.evaluate(() => localStorage.getItem('gn_player_id'))));
      const awayN = o => o.page.evaluate(() => [...document.querySelectorAll('.chip')].filter(c => c.querySelector('.chip-away')).map(c => c.querySelector('.chip-name')?.textContent));
      for (const i of [0, 1, 2]) await all[i].page.evaluate(() => window.__hide());
      for (const i of [0, 1, 2]) await rest(all[3], 'PATCH', `players?id=eq.${ids[i]}`, { last_seen: new Date(Date.now() - 120000).toISOString() });
      let t0 = Date.now(), aw = [];
      while (Date.now() - t0 < 25000) { aw = await awayN(all[3]); if (aw.length >= 3) break; await sleep(300); }
      const showTime = Date.now() - t0;
      log(`  C4 away chips on phone 4 after ${showTime}ms: ${JSON.stringify(aw)}`);
      await all[3].page.screenshot({ path: S + '/shots/regress-away.png' }).catch(() => {});
      await all[3].page.evaluate(() => window.__hide()); await sleep(500);
      await all[3].page.evaluate(() => window.__show());
      const t1 = Date.now(); const samples = []; let gone = -1;
      while (Date.now() - t1 < 1500) { const a = await awayN(all[3]); samples.push(a.length); if (a.length === 0 && gone < 0) gone = Date.now() - t1; await sleep(100); }
      log(`  C4 samples (away chip count per 100ms): ${samples.join(',')}`);
      const stayGone = samples.slice(samples.findIndex(x => x === 0)).every(x => x === 0);
      rec('4 visibility grace re-render', aw.length >= 3 && gone >= 0 && gone <= 300 && stayGone, `away chips shown (${aw.length}) then cleared ${gone}ms after phone-4 visible again; stayed gone through 1.5s=${stayGone}`);
      // restore the three
      for (const i of [0, 1, 2]) await all[i].page.evaluate(() => window.__show());
      for (const i of [0, 1, 2]) await rest(all[3], 'PATCH', `players?id=eq.${ids[i]}`, { last_seen: new Date().toISOString() });
      await sleep(2000);
    }

    // ---- start game
    await host().page.click('button:has-text("Start")');
    await Promise.all(act().map(o => o.page.waitForFunction(() => !document.querySelector('.code'), null, { timeout: 15000 })));
    await sleep(800);

    // ---- CHECK 2 + 3
    let c2ok = true; const fails = []; const kseq = []; const seqs = [[], [], [], []]; const lat = []; const types = [];
    for (let c = 1; c <= 15; c++) {
      if (c > 6 && stats.vote && stats.giv) break;
      await toReady();
      const ss = await states();
      const sigs = new Set(ss.map(s => s.kort + '|' + s.text));
      if (sigs.size !== 1) { c2ok = false; fails.push(`card ${c} differs`); }
      ss.forEach((s, i) => seqs[i].push(s.kort + '|' + s.text));
      const n0 = ss[0].kort; types.push(ss[0].type);
      log(`card ${c} (Kort ${n0}) [${ss[0].type}] "${ss[0].text.slice(0, 50)}"`);
      let last;
      for (const o of act()) { await klarTap(o); last = Date.now(); }
      const w = await waitAll(s => s.kort === n0 + 1, 8000);
      const l = w < 0 ? -1 : Date.now() - last; lat.push(l);
      await sleep(2800);
      const ks = await kortAll(); kseq.push(n0);
      const stable = ks.every(k => k === n0 + 1);
      log(`  -> next after ${l}ms, 2.8s later kort=${ks.join('/')}`);
      if (l < 0 || !stable) { c2ok = false; fails.push(`card ${c}: lat ${l} kort ${ks}`); }
    }
    const same = new Set(seqs.map(s => s.join('\n'))).size === 1;
    const incr = kseq.every((k, i) => i === 0 || k === kseq[i - 1] + 1);
    rec('2 six+ cards all-Klar', c2ok && same && incr && kseq.length >= 6, `${kseq.length} cards played, Kort ${kseq.join(',')} +1 each=${incr}; card texts identical on 4 phones=${same}; no double advance (stable 2.8s); latency ms ${lat.join(',')}; ${fails.join(' | ')}`);
    if (stats.vote || stats.giv) rec('3 vote/giv card', (!stats.vote || stats.voteOk) && (!stats.giv || stats.givOk), `vote seen ${stats.vote} (ok=${!!stats.voteOk}), giv seen ${stats.giv} (ok=${!!stats.givOk})`);
    else log('N/A 3: no vote/giv card appeared naturally in ' + kseq.length + ' cards (types: ' + types.join(',') + ')');

    // ---- CHECK 5 end game
    await toReady().catch(() => {});
    {
      await host().page.click('button.menu-btn'); await sleep(300);
      const t0 = Date.now();
      await host().page.click('.menu-panel .end-btn');
      const w = await waitAll(s => s.ended, 12000);
      log(`  C5 ended on all after ${w}ms`);
      await sleep(Math.max(0, 1000 - (Date.now() - t0 - Math.max(w, 0))));
      const tHome = Date.now();
      await host().page.click('button:has-text("Til forsiden")');
      const samples = []; // per 200ms: [hostStart, guestsEnded]
      while (Date.now() - tHome < 5200) {
        const ss = await states();
        samples.push({ t: Date.now() - tHome, hostStart: ss[0].start, hostEnded: ss[0].ended, g: ss.slice(1).map(s => s.ended) });
        await sleep(200);
      }
      const hostFlicker = samples.filter((s, i) => i > 1 && !s.hostStart).length;
      const guestDrop = samples.filter(s => s.g.some(x => !x)).length;
      log(`  C5 samples: hostNotStart=${hostFlicker} guestNotEnded=${guestDrop} of ${samples.length}; first host start at ${(samples.find(s => s.hostStart) || {}).t}ms`);
      const last = samples[samples.length - 1];
      await sleep(Math.max(0, 6500 - (Date.now() - t0)));
      const q = async (t, f) => { const r = await rest(host(), 'GET', `${t}?${f}&select=*`); try { return JSON.parse(r.t).length; } catch { return r.s; } };
      const counts = { rooms: await q('rooms', `code=eq.${code}`), players: await q('players', `room_code=eq.${code}`), answers: await q('answers', `room_code=eq.${code}`), ready: await q('ready', `room_code=eq.${code}`), votes: await q('votes', `room_code=eq.${code}`) };
      log('  C5 DB counts at ~6.5s: ' + JSON.stringify(counts));
      const fin = await states();
      rec('5 end game', w >= 0 && last.hostStart && hostFlicker === 0 && fin.slice(1).every(s => s.ended) && guestDrop === 0 && Object.values(counts).every(v => v === 0), `ended on all in ${w}ms; host after Til forsiden at +1s: start screen at +5s=${last.hostStart}, non-start samples after first=${hostFlicker}; guests stay on "Spillet er slut" (final=${fin.slice(1).map(s => s.ended)}, dropouts=${guestDrop}); DB rows ${JSON.stringify(counts)}`);
    }
  } catch (e) {
    log('FATAL', e.stack || e.message);
    const ss = await states().catch(() => []);
    log('  states', JSON.stringify(ss.map(s => [s.kort, s.type, s.ready, s.ended, s.start])));
  }
  // cleanup
  try {
    const p = (await browser.newPage()); await p.goto('about:blank');
    const r = await p.evaluate(async ([SB, KEY, code]) => {
      const H = { apikey: KEY, 'Content-Type': 'application/json' };
      const rm = (await (await fetch(`${SB}/rest/v1/rooms?code=eq.${code}&select=host_id,state`, { headers: H })).json())[0];
      if (!rm) return 'room already gone';
      await fetch(`${SB}/rest/v1/rooms?code=eq.${code}`, { method: 'PATCH', headers: H, body: JSON.stringify({ state: { ...rm.state, phase: 'ended' } }) });
      const e = await fetch(`${SB}/rest/v1/rpc/end_room`, { method: 'POST', headers: H, body: JSON.stringify({ p_code: code, p_player: rm.host_id }) });
      return 'cleanup end_room ' + e.status + ' ' + await e.text();
    }, [SB, KEY, code]);
    log('CLEANUP: ' + r);
  } catch (e) { log('cleanup err ' + e.message); }
  log('CONSOLE ERRORS:', errs.length ? '\n  ' + errs.join('\n  ') : 'none');
  log('SUMMARY', JSON.stringify(results.map(r => [r.n, r.ok])));
  await browser.close();
})();
