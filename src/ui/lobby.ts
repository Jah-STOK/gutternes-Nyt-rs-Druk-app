import { h } from './render';
import type { RoomCtx } from './types';
import { hostBtn, hostGoneBox } from './game';
import { canStart, hostGone, isHost } from './viewModel';

export function playerGrid(ctx: RoomCtx): HTMLElement {
  const { players, room } = ctx.snap;
  return h(
    'div',
    { class: 'grid' },
    players.map((p) =>
      h('div', { class: 'chip' + (p.id === ctx.me ? ' me' : '') }, (p.id === room.host_id ? '👑 ' : '') + p.name),
    ),
  );
}

export function lobbyScreen(ctx: RoomCtx): HTMLElement {
  const n = ctx.snap.players.length;
  const host = isHost(ctx.snap, ctx.me);
  return h(
    'section',
    { class: 'lobby' },
    h('p', { class: 'hint' }, 'Rumkode – giv den til vennerne'),
    h('div', { class: 'code' }, ctx.code),
    h('p', { class: 'hint' }, `${n}/15 spillere`),
    playerGrid(ctx),
    host
      ? hostBtn(ctx, 'Start', () => ctx.actions.start(), 'big', !canStart(n))
      : hostGone(ctx.snap)
        ? hostGoneBox(ctx)
        : h('p', { class: 'hint' }, 'Venter på at værten starter…'),
    host && !canStart(n) ? h('p', { class: 'hint' }, 'Der skal mindst være 2 spillere') : null,
  );
}
