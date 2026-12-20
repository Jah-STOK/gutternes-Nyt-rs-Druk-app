import { h } from './render';
import { playerChip } from './chips';
import { icon } from './icons';
import type { RoomCtx } from './types';
import { hostBtn, waitingFor } from './game';
import { canStart, isHost } from './viewModel';
import { autoSettingsPanel } from './games/autosettings';
import { MAX_PLAYERS } from '../net/room';

export function playerGrid(ctx: RoomCtx): HTMLElement {
  const { players, room } = ctx.snap;
  return h(
    'div',
    { class: 'grid' },
    players.map((p) =>
      playerChip(p, { me: p.id === ctx.me, host: p.id === room.host_id }),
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
    h('p', { class: 'hint count' }, icon('users', 20), `${n}/${MAX_PLAYERS} spillere`),
    playerGrid(ctx),
    autoSettingsPanel(ctx),
    host
      ? hostBtn(ctx, 'Start', () => ctx.actions.start(), 'big', !canStart(n), 'play')
      : waitingFor(ctx, 'Venter på at værten starter…'),
    host && !canStart(n) ? h('p', { class: 'hint' }, 'Der skal mindst være 2 spillere') : null,
  );
}
