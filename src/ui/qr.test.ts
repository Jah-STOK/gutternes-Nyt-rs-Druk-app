import { afterEach, describe, expect, it, vi } from 'vitest';
import { qrModel, qrSvg } from './qr';

/** Minimal DOM stub (tests run in node). */
class El {
  attrs: Record<string, string> = {};
  kids: El[] = [];
  constructor(public tag: string) {}
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  append(...k: El[]) { this.kids.push(...k); }
  find(t: string): El | undefined { return this.kids.find((k) => k.tag === t); }
}

describe('qr', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('qrModel: square size = 17 + 4*version + 8 quiet, deterministic, input-dependent', () => {
    const a = qrModel('https://x.dk/app/?r=ABCD');
    expect((a.total - 8 - 17) % 4).toBe(0);
    expect(a.d.length).toBeGreaterThan(50);
    expect(qrModel('https://x.dk/app/?r=ABCD')).toEqual(a);
    expect(qrModel('https://x.dk/app/?r=ABCE').d).not.toBe(a.d);
  });

  it('qrSvg: svg with viewBox, white bg and a path', () => {
    vi.stubGlobal('document', { createElementNS: (_ns: string, t: string) => new El(t) });
    const svg = qrSvg('https://x.dk/app/?r=ABCD', 200) as unknown as El;
    const { total, d } = qrModel('https://x.dk/app/?r=ABCD');
    expect(svg.tag).toBe('svg');
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${total} ${total}`);
    expect(svg.getAttribute('width')).toBe('200');
    expect(svg.find('path')?.getAttribute('d')).toBe(d);
    expect(svg.find('rect')?.getAttribute('fill')).toBe('#fff');
  });
});
