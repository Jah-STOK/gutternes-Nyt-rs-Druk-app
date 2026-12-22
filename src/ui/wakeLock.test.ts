import { describe, expect, it } from 'vitest';
import { createWakeLock } from './wakeLock';

/** Behaves like a phone: the system releases every lock when the page is hidden. */
function phone() {
  const locks: { released: boolean; release(): Promise<void> }[] = [];
  return {
    api: { request: async () => { const l = { released: false, release: async () => { l.released = true; } }; locks.push(l); return l; } },
    hide: () => locks.forEach((l) => { l.released = true; }),
    held: () => locks.filter((l) => !l.released).length,
  };
}

describe('screen stays on', () => {
  it('takes a new lock after the system released the old one (switched away and back)', async () => {
    const p = phone();
    const w = createWakeLock(() => p.api);
    await w.on();
    p.hide();
    await w.on();
    expect(p.held()).toBe(1);
  });

  it('never holds two locks', async () => {
    const p = phone();
    const w = createWakeLock(() => p.api);
    await Promise.all([w.on(), w.on()]);
    await w.on();
    expect(p.held()).toBe(1);
  });

  it('lets go when the room is left, also while the request is still on its way', async () => {
    const p = phone();
    const w = createWakeLock(() => p.api);
    const pending = w.on();
    w.off();
    await pending;
    expect(p.held()).toBe(0);
  });

  it('is silent where it is unsupported or refused', async () => {
    await createWakeLock(() => undefined).on();
    await createWakeLock(() => ({ request: async () => { throw new Error('nope'); } })).on();
  });
});
