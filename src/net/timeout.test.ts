import { describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from './timeout';

/** A network where nothing ever answers; only an abort ends the request. */
const dead = (_u: unknown, init?: RequestInit) => new Promise<Response>((_, rej) => {
  if (init?.signal?.aborted) rej(new DOMException('aborted', 'AbortError'));
  init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
});

describe('fetchWithTimeout', () => {
  it('gives up on a request that never answers', async () => {
    vi.useFakeTimers();
    try {
      const done = vi.fn();
      fetchWithTimeout(dead, 10_000)('x').catch((e) => done(e.name));
      await vi.advanceTimersByTimeAsync(9_900);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(done).toHaveBeenCalledWith('AbortError');
    } finally { vi.useRealTimers(); }
  });

  it('still obeys the caller’s own abort signal', async () => {
    const c = new AbortController();
    const r = fetchWithTimeout(dead, 10_000)('x', { signal: c.signal });
    c.abort();
    await expect(r).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('passes an answer straight through', async () => {
    const res = new Response('ok');
    await expect(fetchWithTimeout(async () => res, 10_000)('x')).resolves.toBe(res);
  });
});
