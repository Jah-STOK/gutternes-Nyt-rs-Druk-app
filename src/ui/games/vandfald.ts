import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { readyParts } from '../ready';
import { namesOf } from '../viewModel';
import type { RoomCtx } from '../types';
import type { VandfaldRound } from '../../game/games/types';

export function vandfaldScreen(ctx: RoomCtx, g: VandfaldRound): HTMLElement[] {
  const name = namesOf(ctx.snap, [g.starterId])[0] ?? 'Starteren';
  const player = ctx.snap.players.find((p) => p.id === g.starterId);
  const dir = g.direction === 'med' ? 'med uret' : 'mod uret';
  return [
    h('div', { class: 'card card--vandfald' },
      h('div', { class: 'card-type' }, icon('waterfall', 22), 'Vandfald'),
      h('div', { class: 'hero-ico' }, icon('waterfall', 84)),
      h('div', { class: 'card-text' }, `${name} starter – ${dir}`),
      h('div', { class: 'dir' }, icon(g.direction === 'med' ? 'rotate-cw' : 'rotate-ccw', 30), dir),
      player ? h('div', { class: 'losers one' }, playerChip(player, { me: player.id === ctx.me })) : null,
    ),
    h('div', { class: 'rules' },
      h('strong', { class: 'rules-title' }, icon('glass', 20), 'Reglen'),
      h('p', { style: 'margin:6px 0 0' },
        `Alle begynder at drikke, når ${name} gør. Du må først stoppe, når personen før dig har stoppet. ${name} stopper først, når de vil.`)),
    ...readyParts(ctx, 'Færdig med at drikke ✓'),
  ];
}
