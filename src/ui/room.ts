import { h } from './render';
import { icon } from './icons';
import { logo } from './logo';
import { stopConfetti } from './confetti';
import type { RoomCtx } from './types';
import { lobbyScreen } from './lobby';
import { endedScreen } from './ended';
import { gameScreen, hostGoneBanner } from './game';
import { syncMenu } from './games/menu';
import { isHost } from './viewModel';
import { drinkLevel } from '../game/sips';
import { openQrOverlay } from './qr';
import { soundToggles } from './soundMenu';
import { turnMarker } from './turn';

let menuOpen = false;

/** Header with room code and the menu; shown on every in-room screen. */
export function roomHeader(ctx: RoomCtx): HTMLElement {
  const panel = h(
    'div',
    { class: 'menu-panel', hidden: !menuOpen },
    h('div', { class: 'menu-logo' }, logo({ size: 'sm' })),
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; panel.hidden = true; openQrOverlay(ctx.code); } }, icon('users', 22), 'Vis QR-kode'),
    soundToggles(isHost(ctx.snap, ctx.me)),
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; ctx.actions.ourCards(); } }, icon('cards', 22), 'Vores kort'),
    h('button', { class: 'ghost', onclick: () => { menuOpen = false; ctx.actions.leave(); } }, icon('logout', 22), 'Forlad spil'),
    isHost(ctx.snap, ctx.me)
      ? h('button', { class: 'ghost end-btn', disabled: !!ctx.busy, onclick: () => { menuOpen = false; ctx.actions.endGame(); } }, icon('trash', 22), 'Afslut spillet for alle')
      : null,
  );
  const toggle = h('button', {
    class: 'menu-btn',
    'aria-label': 'Menu',
    onclick: () => {
      menuOpen = !menuOpen;
      panel.hidden = !menuOpen;
      if (menuOpen) stopConfetti();
    },
  }, icon('menu', 26));
  const doed = drinkLevel(ctx.snap.room.state.settings) === 'doed';
  return h('header', { class: 'room-head' },
    h('div', { class: 'room-tags' },
      h('span', { class: 'room-tag' }, `Rum ${ctx.code}`),
      doed ? h('span', { class: 'level-pill', title: 'Dødsdruk' }, '🔥 Dødsdruk') : null),
    toggle, panel);
}

let lastPhase = '';
export function roomScreen(ctx: RoomCtx): HTMLElement {
  const { phase } = ctx.snap.room.state;
  if (phase !== lastPhase) stopConfetti();
  lastPhase = phase;
  syncMenu(isHost(ctx.snap, ctx.me), phase);
  if (phase === 'ended') return endedScreen(() => location.reload());
  const body = phase === 'lobby' ? lobbyScreen(ctx) : gameScreen(ctx);
  return h('main', { class: 'screen', 'data-round': ctx.snap.room.state.round }, roomHeader(ctx), hostGoneBanner(ctx), turnMarker(ctx), body);
}
