import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { SUPABASE_URL } from './src/config';

/** Commit time, so the website and the phone app built from the same commit count as the same version. */
function commitTime(): string {
  try { return execSync('git log -1 --format=%cI', { cwd: __dirname }).toString().trim(); } catch { return new Date().toISOString(); }
}
const built = commitTime();

/**
 * Built pages may only load our own files and talk to our own database. GitHub Pages cannot send security headers, so this
 * is a meta tag; it is left out of the dev server, which needs inline scripts. Inline styles are set by the game itself.
 * The phone app is left out: it only loads its own files, and Capacitor adds a script of its own.
 */
const DB = new URL(SUPABASE_URL).host;
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  `connect-src 'self' https://${DB} wss://${DB}`, "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');

export default defineConfig({
  define: { __BUILD_TIME__: JSON.stringify(built) },
  // The start screen compares its own build time with this file to offer an update.
  plugins: [{
    name: 'version-json',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ built }) }); },
  }, {
    name: 'security-meta',
    apply: 'build',
    transformIndexHtml: () => process.env.CAP_BUILD ? [] : [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  }],
  // The website lives under /gutternes-Nyt-rs-Druk-app/ on GitHub Pages; the phone app loads its files from its own root.
  base: process.env.CAP_BUILD ? './' : '/gutternes-Nyt-rs-Druk-app/',
  // test.html is the test table (several phones + bots); it is only built for the website, never for the phone app.
  build: process.env.CAP_BUILD ? {} : {
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), test: resolve(__dirname, 'test.html') } },
  },
  // Lets palette.test.ts read src/styles.css via ?raw (vitest otherwise stubs plain CSS to '').
  test: { css: { include: [/styles\.css/, /fonts\.css/] }, exclude: ['**/node_modules/**', '**/.claude/**', 'android/**', 'ios/**'] },
});
