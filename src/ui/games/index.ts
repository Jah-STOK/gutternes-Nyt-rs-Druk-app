import { h } from '../render';
import { hostBtn, waitingFor } from '../game';
import { hostGone, isHost } from '../viewModel';
import type { RoomCtx } from '../types';
import { drikhvisScreen } from './drikhvis';
import { flipcupScreen } from './flipcup';
import { forsaetScreen } from './forsaet';
import { quizScreen } from './quiz';
import { gameMenu } from './menu';
import { readyStep, revealTarget } from '../../game/advance';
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
  // Host: the screen's own action buttons (top-level buttons / .actions rows) move into a sticky bar
  // together with "Tilbage til kort" + "Lege", so the primary action never sits below the fold.
  const isAct = (el: HTMLElement) => el.tagName === 'BUTTON' || el.classList.contains('actions');
  // Vandfald is tall, so guests get "Færdig med at drikke" in the sticky bar too.
  const bar = host || g.kind === 'vandfald';
  const acts = bar ? body.filter(isAct) : [];
  if (bar) body = body.filter((el) => !isAct(el));
  const controls = host
    ? h('div', { class: 'host-bar' },
        acts,
        h('div', { class: 'host-bar-row' },
          // Vandfald already has "Gå videre nu", which does the same.
          g.kind === 'vandfald' ? null : hostBtn(ctx, g.kind === 'drikhvis' && g.stage === 'play' ? 'Stop leg' : 'Tilbage til kort', () => ctx.actions.backToCards(), 'ghost', false, 'cards'),
          ...gameMenu(ctx)))
    : acts.length ? h('div', { class: 'host-bar' }, acts)
    : (g.kind === 'flipcup' || g.kind === 'drikhvis') && g.stage === 'play' && !hostGone(ctx.snap) ? null
    : readyStep(st, ctx.snap.players) || revealTarget(st) ? null : waitingFor(ctx, 'Venter på værten…');
  return h('section', { class: 'game has-bar' }, h('p', { class: 'hint center' }, `Runde ${st.round}`), body, controls);
}
