import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setClientForTests } from './supabase';
import { serverNow, touchPlayer } from './room';

vi.mock('./identity', async (orig) => ({ ...(await orig<typeof import('./identity')>()), getPlayerId: () => 'p1' }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** One heartbeat whose reply takes `wait` ms; the database read its clock right at the start. */
async function beat(wait: number, serverAhead = 0): Promise<number> {
  setClientForTests({
    rpc: () => { const at = new Date(Date.now() + serverAhead).toISOString(); return new Promise((r) => setTimeout(() => r({ data: at }), wait)); },
  } as never);
  const done = touchPlayer();
  await vi.advanceTimersByTimeAsync(wait);
  await done;
  return serverNow() - Date.now();
}

it('a slow heartbeat never moves a clock that is already set', async () => {
  expect(await beat(4000)).toBe(-2000); // nothing better yet
  expect(await beat(0, 5000)).toBe(5000);
  expect(await beat(9000, 5000)).toBe(5000);
  expect(await beat(100, 7000)).toBe(6950);
});
