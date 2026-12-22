/** Keeps the phone's screen on while playing. Silently does nothing where it is unsupported or refused. */
interface Lock { released?: boolean; release?: () => Promise<void> }
interface LockApi { request(type: 'screen'): Promise<unknown> }

export function createWakeLock(api: () => LockApi | undefined): { on(): Promise<void>; off(): void } {
  let lock: Lock | null = null;
  let wanted = false;
  let asking = false;
  const drop = (l: Lock | null) => void l?.release?.().catch(() => undefined);
  return {
    /** Call when entering a room and every time the page becomes visible: the system drops the lock when it is hidden. */
    async on() {
      wanted = true;
      if (asking || (lock && !lock.released)) return;
      asking = true;
      try {
        const l = ((await api()?.request('screen')) as Lock | undefined) ?? null;
        if (wanted) lock = l;
        else drop(l);
      } catch {
        /* not allowed / unsupported */
      } finally {
        asking = false;
      }
    },
    off() {
      wanted = false;
      drop(lock);
      lock = null;
    },
  };
}
