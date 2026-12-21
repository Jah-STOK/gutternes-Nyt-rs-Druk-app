import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ on: false }));
vi.mock('../native', () => ({ isNativeApp: () => native.on }));

const store = new Map<string, string>();
const mapStorage = (m: Map<string, string>) => ({
  getItem: (k: string) => m.get(k) ?? null,
  setItem: (k: string, v: string) => void m.set(k, v),
  removeItem: (k: string) => void m.delete(k),
});
(globalThis as any).localStorage = mapStorage(store);
(globalThis as any).sessionStorage = mapStorage(new Map());

import { NATIVE_REJOIN_MS, clearLastRoom, getNativeRoom, markRoomClosed, setLastRoom, touchNativeRoom } from './identity';

describe('native app room memory', () => {
  beforeEach(() => {
    store.clear();
    vi.useFakeTimers();
    return () => vi.useRealTimers();
  });

  it('is never written in a browser', () => {
    native.on = false;
    setLastRoom('ABCD');
    expect(store.size).toBe(0);
    expect(getNativeRoom()).toBeNull();
  });

  it('keeps the room for 10 minutes after the last heartbeat', () => {
    native.on = true;
    setLastRoom('ABCD');
    vi.advanceTimersByTime(NATIVE_REJOIN_MS - 1000);
    touchNativeRoom();
    markRoomClosed('ABCD'); // pagehide is not leaving
    vi.advanceTimersByTime(NATIVE_REJOIN_MS - 1000);
    expect(getNativeRoom()).toBe('ABCD');
    vi.advanceTimersByTime(2000);
    expect(getNativeRoom()).toBeNull();
  });

  it('is cleared together with the session room', () => {
    native.on = true;
    setLastRoom('ABCD');
    clearLastRoom();
    expect(getNativeRoom()).toBeNull();
  });
});
