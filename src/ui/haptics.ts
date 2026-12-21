import { nativeTap } from '../native';

/** Very short "tick" on button taps: real haptics in the phone app, vibrate() in browsers that support it (Android). */
export function tick(ms = 12): void {
  if (nativeTap(ms >= 30 ? 'medium' : 'light')) return;
  try { navigator.vibrate?.(ms); } catch { /* unsupported or blocked */ }
}

export function initHaptics(): void {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button');
    if (b && !(b as HTMLButtonElement).disabled) tick();
  }, true);
}
