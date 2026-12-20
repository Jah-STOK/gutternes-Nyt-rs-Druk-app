import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/gutternes-Nyt-rs-Druk-app/',
  // Lets palette.test.ts read src/styles.css via ?raw (vitest otherwise stubs plain CSS to '').
  test: { css: { include: [/styles\.css/] } },
});
