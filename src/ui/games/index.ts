import { h } from '../render';
import { hostBtn, waitingFor } from '../game';
import { answersFor, hostGone, hostWaitText, isHost } from '../viewModel';
import type { RoomCtx } from '../types';
import { drikhvisScreen } from './drikhvis';
import { flipcupScreen } from './flipcup';
import { forsaetScreen } from './forsaet';
import { quizScreen } from './quiz';
import { gameMenu } from './menu';
import { readyParts } from '../ready';
import { isLastScreen, readyStep, revealTarget } from '../../game/advance';
import { kongenScreen } from './kongen';
import { rodsortScreen } from './rodsort';
import { sandhedScreen } from './sandhed';
import { tosandhederScreen } from './tosandheder';
import { vandfaldScreen } from './vandfald';

/** Screen for phase 'game': dispatches on game.kind and adds the host controls. */
export function miniGameScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const g = st.game;
  if (!g) return h('p', { class: 'hint center' }, 'Venter på næste kort…');
  const host = isHost(ctx.snap, ctx.me);
  let body: HTMLElement[];
  switch (g.kind) {
    case 'vandfald': body = vandfaldScreen(ctx, g); break;
    case 'kongen': body = kongenScreen(ctx, g, host); break;
    case 'rodsort': body = rodsortScreen(ctx, g, host); break;
    case 'sandhed': body = sandhedScreen(ctx, g, host); break;
    case 'forsaet': body = forsaetScreen(ctx, g, host); break;
    case 'quiz': body = quizScreen(ctx, g, host); break;
    case 'tosandheder': body = tosandhederScreen(ctx, g, host); break;
    case 'flipcup': body = flipcupScreen(ctx, g, host); break;
    case 'drikhvis': body = drikhvisScreen(ctx, g, host); break;
    default: body = [h('p', { class: 'hint center' }, 'Kommer snart')];
  }
  // Last screen of a game: everybody can tap "Videre", and the round goes on when all have (or the host moves on).
  const last = isLastScreen(st, ctx.snap.players);
  if (last) body = [...readyParts(ctx, g.kind === 'vandfald' ? 'Færdig med at drikke ✓' : 'Videre ✓').reverse(), ...body];
  // Host: the screen's own action buttons (top-level buttons / .actions rows) move into a sticky bar
  // together with "Tilbage til kort" + "Lege", so the primary action never sits below the fold.
  // On a last screen guests get their button in that bar too.
  const isAct = (el: HTMLElement) => el.tagName === 'BUTTON' || el.classList.contains('actions');
  const bar = host || last;
  const acts = bar ? body.filter(isAct) : [];
  if (bar) body = body.filter((el) => !isAct(el));
  if (last) body.push(body.shift()!); // "Klar: 2/4" goes below the result
  const barClass = 'host-bar' + (last ? ' next-bar' : '');
  const wait = hostWaitText(g, ctx.me, answersFor(ctx.snap, st.round).some((a) => a.player_id === ctx.me));
  const controls = host
    ? h('div', { class: barClass },
        acts,
        h('div', { class: 'host-bar-row' },
          // On a last screen "Gå videre nu" already does this.
          last ? null : hostBtn(ctx, g.kind === 'drikhvis' && g.stage === 'play' ? 'Stop leg' : 'Tilbage til kort', () => ctx.actions.backToCards(), 'ghost', false, 'cards'),
          ...gameMenu(ctx)))
    : last ? h('div', { class: barClass }, acts)
    : (g.kind === 'flipcup' || g.kind === 'drikhvis') && g.stage === 'play' && !hostGone(ctx.snap) ? null
    : readyStep(st, ctx.snap.players) || revealTarget(st) || !wait ? null : waitingFor(ctx, wait);
  return h('section', { class: 'game has-bar' }, body, controls);
}
