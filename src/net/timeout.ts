/** Longest wait for one database request. A request that hangs would otherwise block every later refresh. */
export const REQUEST_TIMEOUT_MS = 10_000;

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** The timer also covers reading the answer, so it is left running; aborting a finished request does nothing. */
export function fetchWithTimeout(base: Fetch, ms = REQUEST_TIMEOUT_MS): Fetch {
  return (input, init = {}) => {
    const c = new AbortController();
    const outer = init.signal;
    if (outer?.aborted) c.abort();
    else outer?.addEventListener('abort', () => c.abort(), { once: true });
    setTimeout(() => c.abort(), ms);
    return base(input, { ...init, signal: c.signal });
  };
}
