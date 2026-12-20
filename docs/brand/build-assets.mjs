// Renders static brand assets (public/logo.svg, favicon.svg, icons, og.png) from docs/brand/logo-kilde.html.
// Usage: node docs/brand/build-assets.mjs   (needs Playwright + Chromium and network for Google Fonts)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const src = 'file://' + root + 'docs/brand/logo-kilde.html';
const STYLE = '<style>@import url("https://fonts.googleapis.com/css2?family=Fredoka:wght@700&amp;display=block");.t{font-family:Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif;font-weight:700}</style>';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.goto(src);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

const svgOf = (id) => page.evaluate((i) => {
  const e = document.getElementById(i).cloneNode(true);
  e.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  e.removeAttribute('id');
  return e.outerHTML;
}, id);
const lg = await svgOf('lg');
const icon = await svgOf('icon');
const withStyle = (s) => s.replace(/(<svg[^>]*>)/, `$1${STYLE}`);
writeFileSync(root + 'public/logo.svg', withStyle(lg).replace(' width="640" height="470"', ''));
writeFileSync(root + 'public/favicon.svg', withStyle(icon).replace(' width="256" height="256"', ''));

async function render(html, w, h, out, transparent = true) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@700&display=block" rel="stylesheet"><style>html,body{margin:0;background:${transparent ? 'transparent' : '#120a2e'}}.t{font-family:Fredoka;font-weight:700}svg{display:block}</style>${html}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  await p.screenshot({ path: root + out, omitBackground: transparent });
  await p.close();
}
const sized = (s, n) => s.replace('width="256" height="256"', `width="${n}" height="${n}"`);
await render(sized(icon, 512), 512, 512, 'public/icon-512.png');
await render(sized(icon, 192), 192, 192, 'public/icon-192.png');
// iOS rounds the corners itself: ship a full-bleed square.
await render(sized(icon.replace('rx="56"', 'rx="0"'), 180), 180, 180, 'public/apple-touch-icon.png', false);
const ogLogo = lg.replace('width="640" height="470"', 'width="560" height="411"');
await render(`<div style="width:1200px;height:630px;display:flex;align-items:center;gap:30px;padding:0 70px;box-sizing:border-box;background:radial-gradient(circle at 28% 50%,#4b1d86 0,#2b0b4f 45%,#120a2e 100%)">
  ${ogLogo}
  <div style="color:#fff;font-family:Fredoka;font-weight:700;font-size:54px;line-height:1.15;max-width:460px">Drukspil til nytår<div style="color:#FFD23F;font-size:38px;margin-top:14px">Alle på hver sin telefon</div></div></div>`, 1200, 630, 'public/og.png', false);
await browser.close();
