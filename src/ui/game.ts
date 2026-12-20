import type { Card } from '../game/types';
import { DEFAULT_CARDS } from '../game/cards';
import { getCustomCards, withCustom } from '../net/cards';
import { roleFor } from '../game/imposter';
import { h } from './render';
import type { RoomCtx } from './types';
import {
  TYPE_LABELS, canImposter, imposterView, hostGone, isHost, joinNames, myVote, namesOf, resultText, voteProgress,
} from './viewModel';

/** Single source of the card list the host plays with: defaults plus the deck's custom cards (2× weight). */
export function getRoomCards(): Card[] {
  return withCustom(DEFAULT_CARDS, getCustomCards());
}

let holding = false;
if (typeof document !== 'undefined') {
  const release = () => {
    holding = false;
    document.querySelectorAll<HTMLElement>('.hold').forEach(paintHold);
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
}

function paintHold(el: HTMLElement): void {
  const text = el.dataset.role ?? '';
  el.classList.toggle('open', holding);
  el.textContent = holding ? text : 'Hold for at se dit ord';
}

function holdArea(role: string): HTMLElement {
  const el = h('div', {
    class: 'hold',
    'data-role': role,
    oncontextmenu: (e: Event) => e.preventDefault(),
    onpointerdown: (e: Event) => { e.preventDefault(); holding = true; paintHold(el); },
    onpointerleave: () => { holding = false; paintHold(el); },
  });
  paintHold(el);
  return el;
}

function voteGrid(ctx: RoomCtx): HTMLElement {
  const mine = myVote(ctx.snap, ctx.me);
  return h(
    'div',
    { class: 'grid' },
    ctx.snap.players.map((p) =>
      h('button', { class: 'pbtn' + (mine === p.id ? ' sel' : ''), onclick: () => ctx.actions.vote(p.id) }, p.name),
    ),
  );
}

function voteBlock(ctx: RoomCtx): HTMLElement[] {
  return [voteGrid(ctx), h('p', { class: 'hint center' }, voteProgress(ctx.snap).text)];
}

function rulesStrip(ctx: RoomCtx): HTMLElement | null {
  const { rules } = ctx.snap.room.state;
  if (!rules.length) return null;
  return h(
    'div',
    { class: 'rules' },
    h('strong', null, 'Aktive regler'),
    h('ul', null, rules.map((r) => h('li', null, r.text))),
  );
}

/** Host button: disabled and labelled "Vent…" while a write is in flight. */
export function hostBtn(ctx: RoomCtx, label: string, fn: () => void, cls = 'big', off = false): HTMLElement {
  return h('button', { class: cls, disabled: off || !!ctx.busy, onclick: fn }, ctx.busy ? 'Vent…' : label);
}

function hostButtons(ctx: RoomCtx, ...first: (HTMLElement | null)[]): HTMLElement {
  const n = ctx.snap.players.length;
  return h(
    'div',
    { class: 'actions' },
    first,
    hostBtn(ctx, 'Imposter-runde', () => ctx.actions.imposterRound(), 'ghost', !canImposter(n)),
  );
}

const nextBtn = (ctx: RoomCtx) => hostBtn(ctx, 'Næste kort', () => ctx.actions.next());
/** Always offers a takeover: a locked/dead host phone keeps its player row, so hostGone never fires. */
export function takeoverBtn(ctx: RoomCtx): HTMLElement {
  return h('button', {
    class: 'ghost',
    onclick: () => { if (confirm('Vil du overtage som vært?')) ctx.actions.claimHost(); },
  }, 'Værten svarer ikke? Bliv vært');
}

export function waitingFor(ctx: RoomCtx, text = 'Venter på værten…'): HTMLElement {
  return hostGone(ctx.snap)
    ? hostGoneBox(ctx)
    : h('div', { class: 'actions' }, h('p', { class: 'hint center' }, text), takeoverBtn(ctx));
}

const waiting = (ctx: RoomCtx) => waitingFor(ctx);

export function hostGoneBox(ctx: RoomCtx): HTMLElement {
  return h(
    'div',
    { class: 'rules' },
    h('p', { class: 'center', style: 'margin:0 0 10px' }, 'Værten er væk – tryk ⋯ → Bliv vært'),
    h('button', { class: 'big', onclick: () => ctx.actions.claimHost() }, 'Bliv vært'),
  );
}

function cardScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const cur = st.current;
  if (!cur) return h('p', { class: 'hint center' }, 'Venter på næste kort…');
  const host = isHost(ctx.snap, ctx.me);
  const isMest = cur.card.type === 'mest';
  const result = st.phase === 'result' ? st.result : undefined;
  const cardEl = h(
    'div',
    { class: `card card--${cur.card.type}` },
    h('div', { class: 'card-type' }, TYPE_LABELS[cur.card.type]),
    h('div', { class: 'card-text' }, cur.text),
  );
  const parts: (HTMLElement | HTMLElement[] | null)[] = [
    h('p', { class: 'hint center' }, `Kort ${st.round}`),
    cardEl,
    rulesStrip(ctx),
  ];
  if (result) {
    parts.push(h('div', { class: 'verdict' }, resultText(namesOf(ctx.snap, result.loserIds), result.loserIds.length)));
    parts.push(host ? hostButtons(ctx, nextBtn(ctx)) : waiting(ctx));
  } else if (isMest) {
    parts.push(voteBlock(ctx));
    parts.push(
      host
        ? hostButtons(ctx, hostBtn(ctx, 'Vis resultat', () => ctx.actions.showResult()))
        : waitingFor(ctx, 'Venter på værten…'),
    );
  } else {
    parts.push(host ? hostButtons(ctx, nextBtn(ctx)) : waiting(ctx));
  }
  return h('section', { class: 'game' }, parts);
}

function imposterScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const round = st.imposter;
  if (!round) return h('p', { class: 'hint center' }, '…');
  const host = isHost(ctx.snap, ctx.me);
  const head = h('div', { class: 'card card--imposter' }, h('div', { class: 'card-type' }, 'Imposter'));

  if (st.phase === 'result') {
    const v = imposterView(ctx.snap)!;
    return h(
      'section',
      { class: 'game' },
      head,
      h('p', { class: 'center' }, `Imposter${v.imposterNames.length > 1 ? 'e' : ''}: `, h('strong', null, joinNames(v.imposterNames))),
      h('p', { class: 'center' }, 'Ordet var: ', h('strong', null, v.word), ` (${v.category})`),
      v.votedOutNames.length ? h('p', { class: 'hint center' }, `Afstemning pegede på ${joinNames(v.votedOutNames)}`) : null,
      h('div', { class: 'verdict' }, `${v.headline} 🍻`),
      host ? hostButtons(ctx, nextBtn(ctx)) : waiting(ctx),
    );
  }

  if (round.voting) {
    return h(
      'section',
      { class: 'game' },
      head,
      h('p', { class: 'center' }, round.imposterIds.length > 1
        ? `Stem på den du mistænker mest – de ${round.imposterIds.length} med flest stemmer er ude`
        : 'Stem på den du mistænker mest'),
      voteBlock(ctx),
      host ? h('div', { class: 'actions' }, hostBtn(ctx, 'Vis resultat', () => ctx.actions.showResult())) : waitingFor(ctx, 'Venter på værten…'),
    );
  }

  return h(
    'section',
    { class: 'game' },
    head,
    holdArea(roleFor(round, ctx.me).text),
    h('p', { class: 'center' }, 'Sig ét ord på skift – derefter afstemning'),
    host
      ? h('div', { class: 'actions' }, hostBtn(ctx, 'Afstemning', () => ctx.actions.startVoting()))
      : waiting(ctx),
  );
}

export function gameScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  if (st.imposter && (st.phase === 'imposter' || st.phase === 'result')) return imposterScreen(ctx);
  return cardScreen(ctx);
}
