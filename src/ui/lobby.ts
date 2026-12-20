import { eligible } from '../game/presence';
import { h } from './render';
import { playerChip, popDelays } from './chips';
import { icon } from './icons';
import { logo } from './logo';
import type { RoomCtx } from './types';
import { hostBtn, waitingFor } from './game';
import { canStart, isHost } from './viewModel';
import { autoSettingsPanel } from './games/autosettings';
import { MAX_PLAYERS } from '../net/room';

export function playerGrid(ctx: RoomCtx): HTMLElement {
  const { players, room } = ctx.snap;
  const delays = popDelays(`lobby:${ctx.code}`, players.map((p) => p.id));
  return h(
    'div',
    { class: 'grid' },
    players.map((p, i) =>
      playerChip(p, { me: p.id === ctx.me, host: p.id === room.host_id, pop: delays[i] }),
    ),
  );
}

export function lobbyScreen(ctx: RoomCtx): HTMLElement {
  const n = eligible(ctx.snap.players).length;
  const total = ctx.snap.players.length;
  const host = isHost(ctx.snap, ctx.me);
  return h(
    'section',
    { class: 'lobby' },
    h('div', { class: 'lobby-logo' }, logo({ size: 'sm' })),
    h('p', { class: 'hint center label' }, 'Rumkode – giv den til vennerne'),
    h('div', { class: 'code' }, ctx.code),
    h('p', { class: 'hint count' }, icon('users', 20), `${total}/${MAX_PLAYERS} spillere`),
    playerGrid(ctx),
    autoSettingsPanel(ctx),
    host
      ? h('div', { class: 'host-bar' },
          !canStart(n) ? h('p', { class: 'hint center' }, 'Der skal mindst være 2 spillere') : null,
          hostBtn(ctx, 'Start', () => ctx.actions.start(), 'big', !canStart(n), 'play'))
      : waitingFor(ctx, 'Venter på at værten starter…'),
  );
}
