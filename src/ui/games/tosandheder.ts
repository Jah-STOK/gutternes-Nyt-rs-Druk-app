import { eligible } from '../../game/presence';
import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { confettiBurst } from '../confetti';
import { hostBtn } from '../game';
import { forceBtn, readyParts } from '../ready';
import { readyStep } from '../../game/advance';
import { answersFor } from '../viewModel';
import { hasNextTeller, isStatement, tosandhederOutcome } from '../../game/games/tosandheder';
import type { RoomCtx } from '../types';
import type { TosandhederRound } from '../../game/games/types';
import { tx } from '../level';

let lastReveal = '';

const head = (g: TosandhederRound) =>
  h('div', { class: 'card-type' }, icon('mask', 22), `To sandheder og en løgn ${Math.min(g.idx + 1, g.order.length)}/${g.order.length}`);

function chips(ctx: RoomCtx, ids: string[]): HTMLElement {
  return h('div', { class: 'losers', style: 'margin-top:10px' },
    ctx.snap.players.filter((p) => ids.includes(p.id)).map((p) => playerChip(p, { me: p.id === ctx.me })));
}

export function tosandhederScreen(ctx: RoomCtx, g: TosandhederRound, host: boolean): HTMLElement[] {
  const teller = ctx.snap.players.find((p) => p.id === g.order[g.idx]);
  // Same filter as tosandhederNextState and readyStep, so "Spring over" never leads to an error.
  const more = hasNextTeller(g, eligible(ctx.snap.players).map((p) => p.id));

  if (!teller) {
    return [
      h('div', { class: 'card card--tosandheder' }, head(g), h('div', { class: 'card-text' }, 'Fortælleren er gået – spring videre.')),
      ...(host && more ? [hostBtn(ctx, 'Spring over', () => ctx.actions.tosandhederNext(), 'big', false, 'next')] : []),
    ];
  }

  if (g.stage === 'reveal' && g.lie !== undefined) {
    const o = tosandhederOutcome(g, eligible(ctx.snap.players).map((p) => p.id));
    const key = `${ctx.snap.room.state.round}:${g.idx}`;
    if (o.nobodyRight && key !== lastReveal) setTimeout(() => confettiBurst(), 0);
    lastReveal = key;
    const verdict = o.nobodyRight
      ? tx(ctx, `${teller.name} narrede jer alle – giv 3 tår ud`)
      : o.allRight
        ? tx(ctx, `${teller.name} lyver elendigt – drik 2 tår`)
        : null;
    const out: HTMLElement[] = [
      h('div', { class: 'card card--tosandheder reveal' },
        head(g),
        h('div', { class: 'card-text' }, `Løgnen var nr. ${o.lie}`),
        h('p', { class: 'hint center', style: 'margin:8px 0 0' }, `${teller.name} fortalte`)),
    ];
    if (o.right.length) {
      out.push(h('div', { class: 'rules' },
        h('strong', { class: 'rules-title' }, icon('vote', 20), 'Regnede den ud:'), chips(ctx, o.right)));
    }
    if (verdict) out.push(h('div', { class: 'verdict' }, verdict));
    if (o.wrong.length && !o.allRight && !o.nobodyRight) {
      out.push(h('div', { class: 'rules' },
        h('strong', { class: 'rules-title' }, icon('glass', 20), tx(ctx, 'Drikker 1 tår hver:')), chips(ctx, o.wrong)));
    }
    if (readyStep(ctx.snap.room.state, ctx.snap.players)) out.push(...readyParts(ctx));
    return out;
  }

  const round = g.rounds[g.idx];
  const answers = answersFor(ctx.snap, round).filter((a) => isStatement(a.value));
  const isTeller = teller.id === ctx.me;
  const locked = answers.some((a) => a.player_id === teller.id);
  const guesses = answers.filter((a) => a.player_id !== teller.id);
  const mine = answers.find((a) => a.player_id === ctx.me)?.value;
  const others = Math.max(0, eligible(ctx.snap.players).length - 1);

  const opts = ['1', '2', '3'].map((n) =>
    h('button', {
      class: 'quiz-opt tos-opt' + (mine === n ? ' mine' : ''),
      'aria-pressed': String(mine === n),
      onclick: () => ctx.actions.answer(n),
    }, h('span', { class: 'quiz-letter' }, n), h('span', { class: 'quiz-text' }, isTeller ? `${n} er løgnen` : `Udsagn ${n} er løgnen`)));

  const out: HTMLElement[] = [
    h('div', { class: 'card card--tosandheder' },
      head(g),
      h('div', { class: 'card-text' }, isTeller ? 'Du fortæller 2 sandheder og 1 løgn' : `${teller.name} fortæller 2 sandheder og 1 løgn`),
      h('p', { class: 'quip' }, isTeller
        ? 'Sig tre ting om dig selv højt. To er sande, én er løgn. Tryk herunder, hvilken der er løgnen – det er hemmeligt.'
        : 'Sig tre ting om dig selv højt. To er sande, én er løgn.')),
    h('p', { class: 'hint center', style: 'margin:0' }, isTeller ? 'Hvilken er din løgn?' : 'Hvilken tror du er løgnen?'),
    h('div', { class: 'quiz-opts' }, opts),
    h('p', { class: 'hint center' }, `${guesses.length}/${others} har gættet · ${locked ? `${teller.name} har låst sit svar` : `venter på ${teller.name}`}`),
  ];
  if (mine !== undefined) out.push(h('p', { class: 'hint center' }, 'Dit svar er sendt – du kan stadig ændre det'));
  if (host) {
    out.push(forceBtn(ctx, 'Afslør nu', () => ctx.actions.revealNow(), !locked));
    if (more) out.push(hostBtn(ctx, 'Spring over', () => ctx.actions.tosandhederNext(), 'ghost', false, 'next'));
  }
  return out;
}
