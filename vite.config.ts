import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The website lives under /gutternes-Nyt-rs-Druk-app/ on GitHub Pages; the phone app loads its files from its own root.
  base: process.env.CAP_BUILD ? './' : '/gutternes-Nyt-rs-Druk-app/',
  // Lets palette.test.ts read src/styles.css via ?raw (vitest otherwise stubs plain CSS to '').
  test: { css: { include: [/styles\.css/] }, exclude: ['**/node_modules/**', '**/.claude/**', 'android/**', 'ios/**'] },
});
