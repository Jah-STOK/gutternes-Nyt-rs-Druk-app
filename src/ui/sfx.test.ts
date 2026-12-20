import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe('sfx', () => {
  beforeEach(() => { vi.resetModules(); vi.stubGlobal('localStorage', fakeStorage()); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('is a silent no-op without AudioContext', async () => {
    const s = await import('./sfx');
    expect(() => { s.unlockSfx(); s.whoosh(); s.clonk(); s.clatter(); }).not.toThrow();
  });

  it('does not create an AudioContext while muted, and creates one lazily when on', async () => {
    const made = vi.fn();
    class Fake {
      state = 'running'; currentTime = 0; sampleRate = 8000; destination = {};
      constructor() { made(); }
      createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }; }
      createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} }; }
      createBiquadFilter() { return { type: '', Q: { value: 0 }, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }; }
      createBufferSource() { return { buffer: null, connect: (n: unknown) => n, start() {}, stop() {} }; }
      createBuffer(_c: number, len: number) { return { sampleRate: 8000, getChannelData: () => new Float32Array(len) }; }
      resume() { return Promise.resolve(); }
    }
    vi.stubGlobal('AudioContext', Fake);
    const s = await import('./sfx');
    s.setSfxOn(false);
    s.clonk();
    expect(made).not.toHaveBeenCalled();
    s.setSfxOn(true);
    s.clonk(); s.whoosh(); s.clatter();
    expect(made).toHaveBeenCalledTimes(1);
  });

  it('mute toggle defaults on and persists in gn_sfx', async () => {
    const s = await import('./sfx');
    expect(s.sfxOn()).toBe(true);
    s.setSfxOn(false);
    expect(localStorage.getItem('gn_sfx')).toBe('0');
    expect(s.sfxOn()).toBe(false);
    vi.resetModules();
    const again = await import('./sfx');
    expect(again.sfxOn()).toBe(false);
    again.setSfxOn(true);
    expect(again.sfxOn()).toBe(true);
  });
});
