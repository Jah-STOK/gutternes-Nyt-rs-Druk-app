import { h } from '../render';
import { tx } from '../level';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { hostBtn } from '../game';
import { readyParts } from '../ready';
import { readyStep } from '../../game/advance';
import { answersFor } from '../viewModel';
import type { RoomCtx } from '../types';
import type { SandhedRound } from '../../game/games/types';

export function sandhedScreen(ctx: RoomCtx, g: SandhedRound, host: boolean): HTMLElement[] {
  const player = ctx.snap.players.find((p) => p.id === g.playerId);
  const name = player?.name ?? 'Spilleren';
  const chip = player ? h('div', { class: 'losers one' }, playerChip(player, { me: player.id === ctx.me })) : null;
  const head = h('div', { class: 'card-type' }, icon('question', 22), 'Sandhed / konsekvens');

  if (g.choice && g.text) {
    const sandhed = g.choice === 'sandhed';
    return [
      h('div', { class: `card card--${g.choice}` },
        head,
        h('div', { class: 'choice-tag' }, icon(sandhed ? 'eye' : 'bolt', 24), sandhed ? 'Sandhed' : 'Konsekvens'),
        h('div', { class: 'card-text' }, tx(ctx, g.text)),
        chip),
      ...(readyStep(ctx.snap.room.state, ctx.snap.players) ? readyParts(ctx) : []),
    ];
  }

  const sent = answersFor(ctx.snap, ctx.snap.room.state.round).some((a) => a.player_id === ctx.me);
  const mine = g.playerId === ctx.me;
  const body = mine
    ? [
        h('div', { class: 'card-text' }, 'Din tur – vælg!'),
        h('div', { class: 'actions', style: 'margin-top:18px' },
          h('button', { class: 'big choice-btn sandhed', disabled: sent, onclick: () => ctx.actions.answer('sandhed') }, icon('eye', 26), 'Sandhed'),
          h('button', { class: 'big choice-btn konsekvens', disabled: sent, onclick: () => ctx.actions.answer('konsekvens') }, icon('bolt', 26), 'Konsekvens'),
          sent ? h('p', { class: 'hint center' }, 'Valgt – venter på kortet…') : null),
      ]
    : [h('div', { class: 'card-text' }, `${name} vælger…`), chip];
  const out: HTMLElement[] = [h('div', { class: 'card card--sandhed' }, head, body)];
  if (host) out.push(hostBtn(ctx, 'Spring over', () => ctx.actions.sandhedSkip(), 'ghost', false, 'next'));
  return out;
}
