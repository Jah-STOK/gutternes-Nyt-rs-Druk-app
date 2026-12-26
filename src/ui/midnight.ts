import { appNow, countdownLabel, midnightPhase } from './countdown';
import { nativeTap } from '../native';
import { startFireworks } from './fireworks';
import { h } from './render';
import { countdownBeep, fireworkBurst } from './sfx';

/**
 * Client-side only: a global header strip with the New Year countdown and a full-screen
 * overlay around midnight. Created once; ticks once a second and only touches textContent.
 */
export function initMidnight(): void {
  const strip = h('div', { class: 'ny-strip', 'aria-hidden': 'true' });
  document.body.prepend(strip);
  document.body.classList.add('has-strip');

  let overlay: HTMLDivElement | null = null;
  let big: HTMLDivElement | null = null;
  let stage: 'seconds' | 'fireworks' | null = null;
  let stopFx: (() => void) | null = null;
  /** The stage "Luk" was tapped in: closing the countdown must not cost anyone the fireworks. */
  let dismissed: 'seconds' | 'fireworks' | null = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const close = (): void => {
    stopFx?.();
    stopFx = null;
    overlay?.remove();
    overlay = null;
    big = null;
    stage = null;
  };

  const ensureOverlay = (): HTMLDivElement => {
    if (overlay) return overlay;
    big = h('div', { class: 'ny-big' });
    overlay = h(
      'div',
      { class: 'ny-overlay', role: 'dialog', 'aria-label': 'Nytår' },
      h('canvas', { class: 'ny-canvas' }),
      big,
      h('button', { class: 'ny-close ghost', onclick: () => { dismissed = stage; close(); } }, 'Luk'),
    );
    document.body.append(overlay);
    return overlay;
  };

  const tick = (): void => {
    const now = appNow();
    strip.textContent = countdownLabel(now);
    const ph = midnightPhase(now);
    if (ph.kind === 'none') {
      dismissed = null;
      if (overlay) close();
      return;
    }
    if (dismissed === ph.kind) return;
    // A clock corrected backwards just after midnight must not start a second countdown.
    if (ph.kind === 'seconds' && (stage === 'fireworks' || dismissed === 'fireworks')) return;
    const o = ensureOverlay();
    if (ph.kind === 'seconds') {
      stage = 'seconds';
      o.classList.remove('fx');
      big!.className = 'ny-big ny-seconds';
      if (big!.textContent !== String(ph.left)) countdownBeep(ph.left);
      big!.textContent = String(ph.left);
      return;
    }
    if (stage === 'fireworks') return;
    stage = 'fireworks';
    o.classList.add('fx');
    big!.className = 'ny-big ny-hny';
    big!.replaceChildren(h('div', null, 'GODT NYTÅR!'), h('div', { class: 'ny-skaal' }, 'Skål! 🥂'));
    if (!nativeTap('heavy')) navigator.vibrate?.([200, 100, 200]);
    fireworkBurst();
    if (!reduced) stopFx = startFireworks(o.querySelector('canvas')!);
  };

  // Align to second boundaries so the display never lags up to a second.
  const loop = (): void => {
    if (!document.hidden) tick(); // nothing to paint while hidden; the visibilitychange below catches up
    setTimeout(loop, 1000 - appNow().getMilliseconds());
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  loop();
}
