/** Longest time a redraw waits for a finger. Buttons that are held down on purpose (.hold, Flip the cup) carry on after that. */
export const PRESS_MAX_MS = 600;

/**
 * Every redraw replaces the buttons. If that happens between finger down and finger up, the browser drops the tap.
 * `held()` is true while a button is pressed; `flush` runs as soon as the tap is over, so the caller can draw what it put off.
 */
export function createPressGate(target: EventTarget, flush: () => void): { held(): boolean } {
  let down = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const endIn = (ms: number): void => {
    clearTimeout(timer);
    timer = setTimeout(() => { down = false; flush(); }, ms);
  };
  target.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element | null)?.closest?.('button')) return;
    down = true;
    endIn(PRESS_MAX_MS);
  }, true);
  // The click follows right after the finger is lifted (never, if the finger slid away).
  for (const type of ['pointerup', 'pointercancel']) target.addEventListener(type, () => { if (down) endIn(80); }, true);
  // Capture: open before the button's own handler runs, so what it draws is shown at once.
  target.addEventListener('click', () => { if (down) { down = false; endIn(0); } }, true);
  return { held: () => down };
}
