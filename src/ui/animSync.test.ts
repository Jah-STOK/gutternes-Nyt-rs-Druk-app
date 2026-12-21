import { describe, expect, it } from 'vitest';
import { resetAnimationSync, syncAnimations } from './animSync';

/** Minimal stand-in for a DOM tree: only what syncAnimations touches. */
function fakeRoot(items: { className: string; text: string; delay?: string }[]) {
  const els = items.map((i) => ({ className: i.className, textContent: i.text, style: { animationDelay: i.delay ?? '' } }));
  return { root: { querySelectorAll: () => els } as unknown as ParentNode, els };
}

describe('syncAnimations', () => {
  it('lader en animation fortsætte, når elementet bygges igen', () => {
    resetAnimationSync();
    syncAnimations(fakeRoot([{ className: 'card reveal', text: 'A' }]).root, 1000);
    const { root, els } = fakeRoot([{ className: 'card reveal', text: 'A' }]);
    syncAnimations(root, 1700);
    expect(els[0].style.animationDelay).toBe('-700ms');
  });
  it('starter forfra for nyt indhold og glemmer det gamle', () => {
    resetAnimationSync();
    syncAnimations(fakeRoot([{ className: 'card reveal', text: 'A' }]).root, 1000);
    const b = fakeRoot([{ className: 'card reveal', text: 'B' }]);
    syncAnimations(b.root, 1500);
    expect(b.els[0].style.animationDelay).toBe('');
    const a = fakeRoot([{ className: 'card reveal', text: 'A' }]);
    syncAnimations(a.root, 2000);
    expect(a.els[0].style.animationDelay).toBe('');
  });
  it('rører ikke elementer med egen delay', () => {
    resetAnimationSync();
    syncAnimations(fakeRoot([{ className: 'card flip', text: 'A', delay: '-50ms' }]).root, 1000);
    const { root, els } = fakeRoot([{ className: 'card flip', text: 'A', delay: '-90ms' }]);
    syncAnimations(root, 3000);
    expect(els[0].style.animationDelay).toBe('-90ms');
  });
});
