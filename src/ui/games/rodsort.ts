import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { hostBtn } from '../game';
import { answersFor } from '../viewModel';
import type { RoomCtx } from '../types';
import type { RodSortRound } from '../../game/games/types';
import { playingCard } from './playingCard';
import { tx } from '../level';
import { isLastScreen } from '../../game/advance';

const GUESS_LABEL: Record<string, string> = { rod: 'Rød', sort: 'Sort', hoj: 'Højere', lav: 'Lavere' };

export function rodsortScreen(ctx: RoomCtx, g: RodSortRound, host: boolean): HTMLElement[] {
  const player = ctx.snap.players.find((p) => p.id === g.playerId);
  const name = player?.name ?? 'Spilleren';
  const mine = g.playerId === ctx.me;
  const chip = player ? h('div', { class: 'losers one' }, playerChip(player, { me: mine })) : null;
  const resolved = g.guess !== undefined && g.current !== undefined;
  const farveStage = resolved ? g.guess === 'rod' || g.guess === 'sort' : g.stage === 'farve';
  const head = h('div', { class: 'card-type' }, icon('cards', 22), farveStage ? 'Rød eller sort' : 'Højere eller lavere');

  if (resolved) {
    const ok = g.correct === true;
    const cards = farveStage
      ? [playingCard(g.current!, { flip: true })]
      : [playingCard(g.prev ?? g.current!), playingCard(g.current!, { flip: true })];
    const out: HTMLElement[] = [
      h('div', { class: `card card--rodsort ${ok ? 'right' : 'wrong'}` },
        head,
        h('div', { class: 'card-stage two' }, cards),
        h('div', { class: `verdict-tag ${ok ? 'ok' : 'no'}` }, ok ? 'Rigtigt!' : 'Forkert!'),
        h('div', { class: 'card-text' }, tx(ctx, ok ? `${name} giver 2 tår væk` : `${name} drikker 2 tår`)),
        h('p', { class: 'hint', style: 'margin-top:6px' }, `Gættede: ${GUESS_LABEL[g.guess!] ?? g.guess}`),
        chip),
    ];
    if (host) {
      const btns: HTMLElement[] = [];
      // Everybody has had a turn: "Videre ✓" is the main button, and there is no next player.
      const last = isLastScreen(ctx.snap.room.state, ctx.snap.players);
      if (ok) btns.push(hostBtn(ctx, 'Næste gæt', () => ctx.actions.rodsortContinue(), last ? 'ghost' : 'big', false, 'next'));
      if (!last) btns.push(hostBtn(ctx, 'Næste spiller', () => ctx.actions.rodsortNext(), ok ? 'ghost' : 'big', false, 'users'));
      if (btns.length) out.push(h('div', { class: 'actions' }, btns));
    }
    return out;
  }

  const sent = answersFor(ctx.snap, ctx.snap.room.state.round).some((a) => a.player_id === ctx.me);
  const [a, b] = g.stage === 'farve' ? (['rod', 'sort'] as const) : (['hoj', 'lav'] as const);
  const stageCards = g.stage === 'farve' || !g.prev
    ? [playingCard('SA', { back: true })]
    : [playingCard(g.prev), playingCard('SA', { back: true })];
  const body = mine
    ? [
        h('div', { class: 'card-text' }, 'Din tur – gæt!'),
        h('div', { class: 'actions', style: 'margin-top:18px' },
          h('button', { class: `big guess-btn ${a}`, disabled: sent, onclick: () => ctx.actions.answer(a) }, GUESS_LABEL[a]),
          h('button', { class: `big guess-btn ${b}`, disabled: sent, onclick: () => ctx.actions.answer(b) }, GUESS_LABEL[b]),
          sent ? h('p', { class: 'hint center' }, 'Gættet er sendt – venter på kortet…') : null),
      ]
    : [h('div', { class: 'card-text' }, `${name} gætter…`), chip];
  const out: HTMLElement[] = [h('div', { class: 'card card--rodsort' }, head, h('div', { class: 'card-stage two' }, stageCards), body)];
  if (host) out.push(hostBtn(ctx, 'Spring over', () => ctx.actions.rodsortSkip(), 'ghost', false, 'next'));
  return out;
}
