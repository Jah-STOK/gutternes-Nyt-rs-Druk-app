import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPressGate, PRESS_MAX_MS } from './press';

const fire = (t: EventTarget, type: string, onButton = true) => {
  const e = new Event(type);
  Object.defineProperty(e, 'target', { value: { closest: () => (onButton ? {} : null) } });
  t.dispatchEvent(e);
};

describe('a redraw waits for the finger', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('holds from finger down to the click, then draws what was put off', () => {
    const t = new EventTarget(), flush = vi.fn(), g = createPressGate(t, flush);
    fire(t, 'pointerdown');
    expect(g.held()).toBe(true);
    fire(t, 'pointerup');
    expect(g.held()).toBe(true);
    fire(t, 'click');
    expect(g.held()).toBe(false);
    vi.runAllTimers();
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('never waits longer than the limit, also when the finger slides away or stays down', () => {
    const t = new EventTarget(), flush = vi.fn(), g = createPressGate(t, flush);
    fire(t, 'pointerdown');
    vi.advanceTimersByTime(PRESS_MAX_MS);
    expect(g.held()).toBe(false);
    fire(t, 'pointerdown');
    fire(t, 'pointercancel');
    vi.advanceTimersByTime(80);
    expect(g.held()).toBe(false);
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it('ignores touches outside buttons (scrolling)', () => {
    const t = new EventTarget(), g = createPressGate(t, () => undefined);
    fire(t, 'pointerdown', false);
    expect(g.held()).toBe(false);
  });
});
