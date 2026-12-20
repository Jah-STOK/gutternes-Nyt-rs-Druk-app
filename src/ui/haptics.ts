/** Very short "tick" on button taps where the browser supports it (Android); silently ignored elsewhere. */
export function tick(ms = 12): void {
  try { navigator.vibrate?.(ms); } catch { /* unsupported or blocked */ }
}

export function initHaptics(): void {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button');
    if (b && !(b as HTMLButtonElement).disabled) tick();
  }, true);
}
