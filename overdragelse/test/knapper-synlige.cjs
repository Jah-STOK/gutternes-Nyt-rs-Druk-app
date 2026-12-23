// De vigtigste knapper kan ses uden at rulle, på fire skærmstørrelser. Bruger demo-skærmene, så den virker kun mod "npx vite" (ikke weblinket). Ca. 40 s.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5183/gutternes-Nyt-rs-Druk-app/';
const READY = 'result udfordring aldrig regel regler spiller hvemvar&s=reveal imposter imposter-result vandfald sandhed-reveal kongen&k=4 quiz&s=revealed quiz&s=summary tosandheder&s=reveal flipcup&s=done drikhvis&s=done giv-done klar klar&s=on'.split(' ');
const bad = [];
(async () => {
  const b = await chromium.launch();
  await Promise.all([[390, 664], [320, 568], [430, 740], [390, 844]].map(async ([w, h]) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })).newPage();
    const fail = (s, m) => bad.push(`${w}x${h} ${s}: ${m}`);
    p.on('pageerror', (e) => fail('fejl', e.message));
    const open = async (s) => { await p.goto(`${URL}?demo=${s}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250); };
    // Really on screen: inside the window and not covered by something else.
    const seen = (sel, text) => p.evaluate(([sel, text]) => {
      const e = [...document.querySelectorAll(sel)].find((x) => !text || x.textContent.includes(text)); if (!e) return 'findes ikke';
      const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight + 1) return `uden for skærmen (${Math.round(r.bottom)}/${innerHeight})`;
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(t) ? '' : 'dækket';
    }, [sel, text]);
    const want = async (s, sel, text) => { const r = await seen(sel, text); if (r) fail(s, `${text || sel} ${r}`); };
    // Scrolled to the end, every button must be reachable: none hidden behind the floating one.
    const reach = async (s) => {
      const hidden = await p.evaluate(() => { scrollTo(0, 1e6); return [...document.querySelectorAll('main button')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || r.top < 60 || e.closest('.sheet,[hidden]')) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.bottom > innerHeight + 1 || !(t && e.contains(t)); }).map((e) => e.textContent.trim().slice(0, 25)); });
      if (hidden.length) fail(s, `kan ikke nås: ${hidden.join(', ')}`);
    };
    for (const n of [8, 15]) for (const me of ['', '&me=p3']) for (const s of READY) {
      await open(`${s}&n=${n}${me}`); await want(`${s}&n=${n}${me}`, '.ready-btn');
      await reach(`${s}&n=${n}${me}`);
    }
    // Del ud, for a guest and for a host who deals; Træk kort for the host.
    for (const g of ['giv&n=8', 'giv&n=15', 'giv&n=15&host=p1']) { await open(g); await want(g, '.giv-send'); await reach(g); }
    await open('kongen&n=8'); await want('kongen', 'button', 'Træk kort'); await reach('kongen');
    await open('kongen&n=8'); if (await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Træk kort')); return b.offsetWidth < innerWidth - 60; })) fail('kongen', 'Træk kort er smal');
    for (const me of ['', '&me=p2', '&me=p3']) {
      const z = `quiz&s=revealed&n=8${me}`; await open(z); if (h > 600) { await want(z, '.quiz-opt.right'); await want(z, '.rules-title', 'Drikker'); }
      const t = `tosandheder&n=8${me}`; await open(t); if (h > 600) await want(t, '.tos-opt:nth-child(3)');
    }
    await open('lobby&n=15'); await want('lobby', '.host-bar button.big', 'Start');
    await open('mest&n=8'); await want('mest', '.grid .chip:nth-child(2)');
    await open('start'); await want('start', '.code-input'); await want('start', 'button', 'Deltag');
    if (h > 600) await want('start', 'button', 'Opret spil');
    await open('sandhed&n=8');
    if (/Venter på værten/.test(await p.innerText('main'))) fail('sandhed', '"Venter på værten" på min egen tur');
    if (/runde \d/i.test(await p.innerText('main'))) fail('sandhed', 'viser rundenummer');
    await open('lobby&n=15&me=p3');
    const names = await p.$$eval('.chip-name', (l) => l.map((e) => ({ n: e.textContent, f: getComputedStyle(e).fontSize, cut: e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 1, lines: Math.round(e.clientHeight / (parseFloat(getComputedStyle(e).fontSize) * 1.05)) })));
    if (new Set(names.filter((x) => x.n.length <= 9).map((x) => x.f)).size !== 1) fail('navne', 'forskellig størrelse');
    const broken = names.filter((x) => x.cut || (x.lines > 1 && !/[ -]/.test(x.n) && x.n.length <= 9)); if (broken.length) fail('navne', `knækker: ${broken.map((x) => x.n)}`);
  }));
  await b.close();
  console.log(bad.length ? bad.slice(0, 60).join('\n') + `\n${bad.length} FEJL` : 'ALT OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('FATAL', e.message); process.exit(1); });
