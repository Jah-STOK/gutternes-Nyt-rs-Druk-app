import { describe, expect, it } from 'vitest';
import css from '../styles.css?raw';

const root = css.slice(css.indexOf(':root'), css.indexOf('\n}', css.indexOf(':root')));
const INK = '#120a2e';

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function textColor(v: string): string {
  const t = v.trim().toLowerCase();
  if (t === 'var(--ink)') return INK;
  return t.length === 4 ? `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}` : t;
}

const pairs = [...root.matchAll(/--c-([a-z]+):\s*(#[0-9a-fA-F]{6});\s*--f-\1:\s*([^;]+);/g)].map((m) => ({
  name: m[1], bg: m[2].toLowerCase(), fg: textColor(m[3]),
}));

describe('pop palette (src/styles.css :root)', () => {
  it('declares every card type and mini-game', () => {
    const names = pairs.map((p) => p.name);
    for (const n of ['mest', 'hvem', 'udfordring', 'aldrig', 'regel', 'drikhvis', 'spiller', 'hvemvar', 'giv', 'imposter', 'vandfald', 'sandhed', 'konsekvens', 'kongen', 'rodsort', 'forsaet', 'quiz', 'tosandheder', 'right', 'wrong']) {
      expect(names, n).toContain(n);
    }
  });
  it.each(pairs.map((p) => [p.name, p] as const))('%s text contrast is AA (>= 4.5:1), ink text >= 7:1', (_n, p) => {
    const ratio = contrast(p.bg, p.fg);
    expect(ratio).toBeGreaterThanOrEqual(p.fg === INK ? 7 : 4.5);
  });
  it('muted hint text on the stage background is >= 4.5:1', () => {
    const muted = /--fg-muted:\s*(#[0-9a-fA-F]{6})/.exec(root)![1].toLowerCase();
    for (const bg of ['#120a2e', '#1c0c42', '#2b0b4f']) expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('gold primary button: ink text >= 7:1', () => {
    expect(contrast('#ffd23f', INK)).toBeGreaterThanOrEqual(7);
  });
});
