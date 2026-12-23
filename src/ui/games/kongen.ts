import { h } from '../render';
import { icon } from '../icons';
import { hostBtn } from '../game';
import { floating } from '../ready';
import { kongenDone, ruleFor } from '../../game/games/kongen';
import type { RoomCtx } from '../types';
import type { KongenRound } from '../../game/games/types';
import { playingCard } from './playingCard';
import { tx } from '../level';

export function kongenScreen(ctx: RoomCtx, g: KongenRound, host: boolean): HTMLElement[] {
  const done = kongenDone(g);
  const rule = g.current ? ruleFor(g.current, g.kings) : null;
  const lastKing = done && g.kings >= 4;
  const pips = h('div', { class: 'king-pips', 'aria-label': `Konger: ${g.kings}/4` },
    [0, 1, 2, 3].map((i) => h('span', { class: `king-pip${i < g.kings ? ' on' : ''}`, 'aria-hidden': 'true' }, icon('crown', 22))),
    h('span', { class: 'king-count' }, `Konger: ${g.kings}/4`));
  const card = h('div', { class: `card card--kongen${lastKing ? ' final' : ''}` },
    h('div', { class: 'card-type' }, icon('crown', 22), 'Kongens bæger'),
    h('div', { class: 'card-stage' }, g.current ? playingCard(g.current, { flip: true }) : playingCard('SA', { back: true })),
    rule
      ? h('div', { class: 'rule-box' },
          h('div', { class: 'rule-title' }, rule.title),
          h('div', { class: 'rule-text' }, tx(ctx, rule.text)),
          g.extra && g.current && g.current.slice(1) === '4' ? h('div', { class: 'rule-extra' }, `${g.extra[0].toUpperCase()}${g.extra.slice(1)} drikker`) : null)
      : h('div', { class: 'card-text' }, 'Trækker kort…'),
    pips);
  const out: HTMLElement[] = [card];
  if (done) {
    out.push(h('p', { class: 'hint center' }, g.kings >= 4 ? 'Spillet er slut – 4 konger!' : 'Bunken er tom.'));
  } else if (host) {
    out.push(h('div', { class: 'actions' }, floating(hostBtn(ctx, 'Træk kort', () => ctx.actions.kongenDraw(), 'big', false, 'cards'))));
  }
  if (!done) out.push(h('p', { class: 'hint center' }, 'Den, der står for tur, trækker – værten trykker'));
  return out;
}
