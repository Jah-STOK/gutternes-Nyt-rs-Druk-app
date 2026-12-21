/**
 * The room screen is rebuilt from scratch on every snapshot (someone taps Klar, joins, answers …). A rebuilt element
 * would start its CSS animation over: reveal cards flipped again, pulses jumped back to frame 0. This pass gives
 * every animated element that was already on screen a negative animation-delay equal to how long it has been
 * showing, so entry animations stay finished and loops continue exactly where they were.
 */

/** Elements whose CSS animation must survive a re-render. */
const SELECTOR = [
  '.card.flip', '.card.reveal', '.pcard-flip', '.verdict', '.fc-slot.active', '.card--spiller.bunder', '.logo--lg', '.ny-hny',
].join(',');

/** Signature → when it first appeared (performance.now()). */
let firstSeen = new Map<string, number>();

function signature(el: Element, nth: number): string {
  // Class + text identifies "the same thing" across rebuilds; nth separates identical siblings.
  return `${el.className}|${(el.textContent ?? '').slice(0, 160)}|${nth}`;
}

export function syncAnimations(root: ParentNode, now: number = performance.now()): void {
  const next = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const el of root.querySelectorAll<HTMLElement>(SELECTOR)) {
    // Elements that set their own delay (staggered chips, the card flip in game.ts) already handle this.
    if (el.style.animationDelay) continue;
    const base = signature(el, 0);
    const nth = counts.get(base) ?? 0;
    counts.set(base, nth + 1);
    const sig = signature(el, nth);
    const t0 = firstSeen.get(sig) ?? now;
    next.set(sig, t0);
    const age = Math.round(now - t0);
    if (age > 0) el.style.animationDelay = `-${age}ms`;
  }
  firstSeen = next;
}

export function resetAnimationSync(): void {
  firstSeen = new Map();
}
