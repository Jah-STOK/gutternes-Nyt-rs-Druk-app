import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLabel, isNewer, updateReady } from './version';

afterEach(() => vi.unstubAllGlobals());
const own = '2026-12-22T08:47:05+00:00';

describe('version', () => {
  it('shows Danish time', () => {
    expect(buildLabel(own)).toMatch(/^22\. dec\.? kl\. 09[.:]47$/);
    expect(buildLabel('')).toBe('');
    expect(buildLabel('x')).toBe('');
  });
  it('only a later build is newer, across time zones', () => {
    expect(isNewer('2026-12-22T09:47:05+01:00', own)).toBe(false);
    expect(isNewer('2026-12-22T08:47:06Z', own)).toBe(true);
    expect(isNewer('2026-12-21T08:47:06Z', own)).toBe(false);
    expect(isNewer(undefined, own)).toBe(false);
    expect(isNewer('x', own)).toBe(false);
  });
  it('stays quiet offline and when the file is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await updateReady(own)).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    expect(await updateReady(own)).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ built: '2027-01-01T00:00:00Z' }) }));
    expect(await updateReady(own)).toBe(true);
  });
});
