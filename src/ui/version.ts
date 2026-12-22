import { APP_DOWNLOAD_URL, WEB_URL } from '../config';
import { isNativeApp, nativePlatform } from '../native';
import { h } from './render';

/** Commit time of this build (ISO), filled in by vite.config.ts. The website also serves it as version.json. */
declare const __BUILD_TIME__: string;
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';

/** "22. dec. kl. 09.47", always Danish time. '' for an unknown time. */
export function buildLabel(iso: string): string {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '';
  const zone = { timeZone: 'Europe/Copenhagen' } as const;
  const day = d.toLocaleDateString('da-DK', { ...zone, day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('da-DK', { ...zone, hour: '2-digit', minute: '2-digit' });
  return `${day} kl. ${time}`;
}

export function isNewer(remote: unknown, own: string): boolean {
  if (typeof remote !== 'string') return false;
  return Date.parse(remote) > Date.parse(own);
}

/** Asks the website for the newest build; false when offline or unknown, so nobody is bothered for nothing. */
export async function updateReady(own = BUILD_TIME): Promise<boolean> {
  if (!own) return false;
  try {
    const base = isNativeApp() ? WEB_URL : import.meta.env.BASE_URL;
    const res = await fetch(`${base}version.json?t=${Date.now()}`, { cache: 'no-store' });
    return res.ok && isNewer(((await res.json()) as { built?: unknown }).built, own);
  } catch { return false; }
}

/** Start screen: which build this is. */
export function versionText(): HTMLElement | null {
  const label = buildLabel(BUILD_TIME);
  return label ? h('p', { class: 'hint center version' }, `Opdateret ${label}`) : null;
}

/** Start screen: empty until a newer build is out, then an update button. Checks again when the app is reopened. */
export function updateSlot(): HTMLElement {
  const slot = h('div', { class: 'update-slot', 'aria-live': 'polite' });
  const show = () => {
    if (slot.firstChild) return;
    if (isNativeApp() && nativePlatform() !== 'android') {
      slot.append(h('p', { class: 'hint center' }, 'Ny udgave klar – opdater appen i TestFlight'));
      return;
    }
    const go = () => { if (isNativeApp()) location.href = APP_DOWNLOAD_URL; else location.reload(); };
    slot.append(h('button', { class: 'big update-btn', onclick: go }, isNativeApp() ? 'Ny udgave klar – hent den' : 'Ny udgave klar – opdater nu'));
  };
  const check = () => {
    // The start screen is gone (in a game): stop listening.
    if (started && !slot.isConnected) { document.removeEventListener('visibilitychange', check); return; }
    started = true;
    if (document.visibilityState === 'visible') void updateReady().then((yes) => { if (yes) show(); });
  };
  let started = false;
  document.addEventListener('visibilitychange', check);
  check();
  return slot;
}
