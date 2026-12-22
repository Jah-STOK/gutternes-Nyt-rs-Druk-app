import './drikhvis.css';
import { h } from '../render';
import { icon } from '../icons';
import { hostBtn } from '../game';
import { namesOf } from '../viewModel';
import { serverNow } from '../../net/room';
import { STEP_MS, elapsedOf, statementBody, statementOf } from '../../game/games/drikhvis';
import type { RoomCtx } from '../types';
import type { DrikhvisRound } from '../../game/games/types';

/** Shrinking bar: the CSS animation is keyed on `startedAt` (negative delay = time already used), so every phone shows the same position. */
function timerBar(g: DrikhvisRound): HTMLElement {
  const used = elapsedOf(g, serverNow());
  return h('div', { class: 'dh-timer', role: 'presentation' },
    h('div', {
      class: 'dh-bar' + (g.paused ? ' paused' : ''),
      style: `animation-duration:${STEP_MS}ms;animation-delay:-${Math.round(used)}ms`,
    }));
}

export function drikhvisScreen(ctx: RoomCtx, g: DrikhvisRound, host: boolean): HTMLElement[] {
  const head = h('div', { class: 'card-type' }, icon('glass', 22), 'Drik hvis…');
  if (g.stage === 'done') {
    const out: HTMLElement[] = [
      h('div', { class: 'card card--drikhvis dh-card' },
        head,
        h('div', { class: 'card-text dh-end' }, 'Runden er slut – skål!'),
        h('p', { class: 'dh-sip' }, `${g.ids.length} påstande klaret`)),
    ];
    if (host) out.push(hostBtn(ctx, 'Én runde til', () => ctx.actions.drikhvisAgain(), 'ghost', false, 'play'));
    return out;
  }
  const text = statementOf(g);
  const readerId = ctx.snap.room.host_id;
  const reader = host ? 'Du læser op' : `${namesOf(ctx.snap, [readerId])[0] ?? 'Værten'} læser op`;
  // Re-renders inside the 460 ms flip-in continue it (negative delay) instead of restarting it.
  const age = elapsedOf(g, serverNow());
  const fresh = !g.paused && age < 460;
  const card = h('div', { class: `card card--drikhvis dh-card${fresh ? ' flip' : ''}`, style: fresh ? `animation-delay:-${Math.max(0, Math.round(age))}ms` : null },
    head,
    h('div', { class: 'dh-count', 'aria-label': `Påstand ${g.idx + 1} af ${g.ids.length}` }, `${g.idx + 1}/${g.ids.length}`),
    h('p', { class: 'dh-reader' }, reader),
    h('div', { class: 'card-text dh-text', 'aria-live': 'polite' }, statementBody(text)),
    timerBar(g),
    h('p', { class: 'dh-sip' }, g.paused ? 'Pause – ingen drikker lige nu' : 'Passer det på dig? Tag 1 tår – med det samme.'));
  const out: HTMLElement[] = [card];
  if (host) {
    out.push(h('div', { class: 'actions dh-actions' },
      hostBtn(ctx, 'Næste', () => ctx.actions.drikhvisNext(), g.paused ? 'ghost' : 'big', false, 'next'),
      hostBtn(ctx, g.paused ? 'Fortsæt' : 'Pause', () => ctx.actions.drikhvisPause(), g.paused ? 'big' : 'ghost', false, g.paused ? 'play' : undefined)));
  }
  return out;
}
