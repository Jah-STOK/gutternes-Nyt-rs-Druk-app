import { describe, expect, it } from 'vitest';
import { errorMessage } from './render';

const OFFLINE = 'Ingen forbindelse – prøv igen';

describe('errorMessage', () => {
  it.each([
    'TypeError: Failed to fetch', // Chrome/Android
    'TypeError: Load failed', // iPhone
    'NetworkError when attempting to fetch resource.', // Firefox
    'AbortError: signal is aborted without reason', // our own timeout
    'AbortError: Fetch is aborted', // our own timeout on iPhone
  ])('says it in Danish when the network is gone: %s', (m) => {
    expect(errorMessage(new Error(m))).toBe(OFFLINE);
  });

  it('keeps the app’s own messages', () => {
    expect(errorMessage(new Error('Navnet er taget'))).toBe('Navnet er taget');
    expect(errorMessage(null)).toBe('Noget gik galt, prøv igen');
  });
});
