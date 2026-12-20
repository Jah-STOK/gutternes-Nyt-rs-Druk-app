import './cardtypes.css';
import { h } from '../render';
import { icon } from '../icons';
import { MAX_SIPS, sipsLabel } from '../../game/sips';
import type { GameState } from '../../game/types';
import type { RoomCtx } from '../types';

/** The "Spiller" card: a player and an amount fixed at draw time (same on every phone). A 10 is a "BUNDER". */
export function spillerCard(ctx: RoomCtx, cur: NonNullable<GameState['current']>, cls: string): HTMLElement {
  const sc = cur.spiller;
  const name = ctx.snap.players.find((p) => p.id === sc?.playerId)?.name;
  const head = h('div', { class: 'card-type' }, icon('glass', 22), 'Spiller');
  if (!sc) return h('div', { class: `card card--spiller ${cls}` }, head, h('div', { class: 'card-text' }, cur.text));
  if (sc.sips >= MAX_SIPS) {
    return h('div', { class: `card card--spiller bunder ${cls}` },
      head,
      h('div', { class: 'sp-burst', 'aria-hidden': 'true' }, '🍻 🎉 🍻'),
      h('div', { class: 'card-text sp-name' }, `${(name ?? 'Nogen').toLocaleUpperCase('da')} – BUNDER!`),
      h('div', { class: 'card-sub sp-sub' }, 'Hele glasset – 10 tår i bund'));
  }
  return h('div', { class: `card card--spiller ${cls}` },
    head,
    h('div', { class: 'card-text sp-text' },
      `${name ?? 'Nogen'} drikker `,
      h('span', { class: 'sp-n' }, sipsLabel(sc.sips))));
}
