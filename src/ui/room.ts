import { h } from './render';
import type { RoomCtx } from './types';
import { lobbyScreen } from './lobby';
import { gameScreen } from './game';

let menuOpen = false;

/** Header with room code and the "⋯" menu; shown on every in-room screen. */
export function roomHeader(ctx: RoomCtx): HTMLElement {
  const panel = h(
    'div',
    { class: 'menu-panel', hidden: !menuOpen },
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; ctx.actions.claimHost(); } }, 'Bliv vært'),
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; ctx.actions.ourCards(); } }, 'Vores kort'),
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; ctx.actions.leave(); } }, 'Forlad spil'),
  );
  const toggle = h('button', {
    class: 'menu-btn',
    'aria-label': 'Menu',
    onclick: () => {
      menuOpen = !menuOpen;
      panel.hidden = !menuOpen;
    },
  }, '⋯');
  return h('header', { class: 'room-head' }, h('span', { class: 'room-tag' }, `Rum ${ctx.code}`), toggle, panel);
}

export function roomScreen(ctx: RoomCtx): HTMLElement {
  const { phase } = ctx.snap.room.state;
  const body = phase === 'lobby' ? lobbyScreen(ctx) : gameScreen(ctx);
  return h('main', { class: 'screen' }, roomHeader(ctx), body);
}
