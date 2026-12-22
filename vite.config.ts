import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The website lives under /gutternes-Nyt-rs-Druk-app/ on GitHub Pages; the phone app loads its files from its own root.
  base: process.env.CAP_BUILD ? './' : '/gutternes-Nyt-rs-Druk-app/',
  // test.html is the test table (several phones + bots); it is only built for the website, never for the phone app.
  build: process.env.CAP_BUILD ? {} : {
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), test: resolve(__dirname, 'test.html') } },
  },
  // Lets palette.test.ts read src/styles.css via ?raw (vitest otherwise stubs plain CSS to '').
  test: { css: { include: [/styles\.css/] }, exclude: ['**/node_modules/**', '**/.claude/**', 'android/**', 'ios/**'] },
});
