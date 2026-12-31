import { eligible } from '../game/presence';
import { isVoteCard, type Card } from '../game/types';
import { DEFAULT_CARDS } from '../game/cards';
import { getCustomCards, withCustom } from '../net/cards';
import { EXTRA_CARDS, isOffensive, isSpicy } from '../game/spicyCards';
import { roleFor } from '../game/imposter';
import { h } from './render';
import { playerChip, popDelays } from './chips';
import { confettiBurst } from './confetti';
import { icon, type IconName } from './icons';
import type { RoomCtx } from './types';
import { cardLabel, ruleCardsLeft } from '../game/logic';
import { miniGameScreen } from './games/index';
import { spillerCard } from './games/spiller';
import { hvemvarAnswering, hvemvarReveal } from './games/hvemvar';
import { givScreen } from './games/giv';
import { MAX_SIPS } from '../game/sips';
import { tx } from './level';
import { gameMenu } from './games/menu';
import { GIV_WAIT_MS } from '../game/advance';
import { forceBtn, readyButtons, readyInfo } from './ready';
import {
  TYPE_LABELS, canImposter, imposterView, hostGone, isHost, joinNames, myVote, namesOf, resultText, voteProgress,
} from './viewModel';

/** Single source of the card list the host plays with: defaults plus the deck's custom cards (2× weight). */
export function getRoomCards(): Card[] {
  return withCustom([...DEFAULT_CARDS, ...EXTRA_CARDS], getCustomCards());
}

/** True while a finger is on the secret word. The screen must not be rebuilt meanwhile (see render() in main.ts): Safari may not report the lift of a finger whose element is gone. */
let holding = false;
let afterHold: () => void = () => undefined;
export const wordHeld = (): boolean => holding;
/** `fn` runs right after the word is hidden, so the caller can draw what it put off. */
export function onWordReleased(fn: () => void): void { afterHold = fn; }

/** Also called when the game itself moves on, so a lift that was never reported can't show the next word. */
export function hideWord(): void {
  if (!holding) return;
  holding = false;
  document.querySelectorAll<HTMLElement>('.hold').forEach(paintHold);
  setTimeout(() => afterHold(), 0);
}
const RELEASE = ['pointerup', 'pointercancel', 'touchend', 'touchcancel'];
if (typeof document !== 'undefined') {
  for (const type of [...RELEASE, 'visibilitychange']) document.addEventListener(type, hideWord);
  window.addEventListener('blur', hideWord);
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
    onpointerleave: hideWord,
  });
  // Directly on the area too: if it was replaced under the finger, its events no longer reach the document.
  for (const type of RELEASE) el.addEventListener(type, hideWord);
  paintHold(el);
  return el;
}

function voteGrid(ctx: RoomCtx): HTMLElement {
  const mine = myVote(ctx.snap, ctx.me);
  const delays = popDelays(`vote:${ctx.code}:${ctx.snap.room.state.round}`, ctx.snap.players.map((p) => p.id));
  return h(
    'div',
    { class: 'grid' },
    ctx.snap.players.map((p, i) =>
      playerChip(p, { me: p.id === ctx.me, selected: mine === p.id, pop: delays[i], onClick: () => ctx.actions.vote(p.id) }),
    ),
  );
}

function voteBlock(ctx: RoomCtx): HTMLElement[] {
  const mine = myVote(ctx.snap, ctx.me);
  const target = mine ? ctx.snap.players.find((p) => p.id === mine) : undefined;
  return [
    voteGrid(ctx),
    h('p', { class: 'hint center voted-note', 'aria-live': 'polite' },
      target ? `Du stemte på ${target.name} ✓ – tryk for at ændre` : 'Tryk på den, du stemmer på'),
    h('p', { class: 'hint center' }, voteProgress(ctx.snap).text),
  ];
}

function rulesStrip(ctx: RoomCtx): HTMLElement | null {
  const st = ctx.snap.room.state;
  const { rules } = st;
  const expired = st.expiredRules ?? [];
  if (!rules.length && !expired.length) return null;
  const host = isHost(ctx.snap, ctx.me);
  return h(
    'div',
    { class: 'rules' },
    rules.length ? h('strong', { class: 'rules-title' }, icon('sparkles', 20), rules.length === 1 ? 'Aktiv regel' : 'Aktive regler') : null,
    rules.length
      ? h('ul', { class: 'rule-list' }, rules.map((r) => {
          const left = ruleCardsLeft(r, st);
          return h('li', null,
            h('span', { class: 'rule-text' }, BUILTIN_TEXTS.has(r.text) ? tx(ctx, r.text) : r.text, h('small', { class: 'rule-left' }, left <= 1 ? 'sidste kort' : `${left} kort tilbage`)),
            host ? h('button', { class: 'ghost rule-x', 'aria-label': 'Ophæv regel', disabled: !!ctx.busy, onclick: () => ctx.actions.removeRule(r.text) }, 'Ophæv') : null);
        }))
      : null,
    ...expired.map((t) => h('p', { class: 'rule-gone' }, `Regel ophævet: ${BUILTIN_TEXTS.has(t) ? tx(ctx, t) : t}`)),
  );
}

/** Host button: disabled and labelled "Vent…" while a write is in flight. */
export function hostBtn(ctx: RoomCtx, label: string, fn: () => void, cls = 'big', off = false, ic?: IconName): HTMLElement {
  return h('button', { class: cls, disabled: off || !!ctx.busy, onclick: fn }, ic && !ctx.busy ? icon(ic, 22) : null, ctx.busy ? 'Vent…' : label);
}

function hostButtons(ctx: RoomCtx, ...first: (HTMLElement | null)[]): HTMLElement {
  const n = eligible(ctx.snap.players).length;
  const [lege, sheet] = gameMenu(ctx);
  return h(
    'div',
    { class: 'host-bar' },
    first,
    h('div', { class: 'host-bar-row' }, lege, hostBtn(ctx, 'Imposter', () => ctx.actions.imposterRound(), 'ghost', !canImposter(n), 'mask')),
    sheet,
  );
}

/** Everybody taps "Klar ✓"; the host's client advances when all are ready. Host: sticky bar with the fallback button. */
function readyBar(ctx: RoomCtx): HTMLElement {
  const btns = readyButtons(ctx);
  return isHost(ctx.snap, ctx.me) ? hostButtons(ctx, ...btns) : h('div', { class: 'actions' }, btns);
}
export function waitingFor(ctx: RoomCtx, text = 'Venter på værten…'): HTMLElement {
  return h('div', { class: 'actions' }, h('p', { class: 'hint center' }, hostGone(ctx.snap) ? 'Værten er væk…' : text));
}

/** Banner for everybody but the host while the host is away/pruned. A present player can take over. */
export function hostGoneBanner(ctx: RoomCtx): HTMLElement | null {
  if (!hostGone(ctx.snap) || isHost(ctx.snap, ctx.me)) return null;
  return h(
    'div',
    { class: 'host-gone', role: 'status' },
    h('p', null, 'Værten er væk'),
    h('button', { class: 'big', onclick: () => ctx.actions.claimHost() }, icon('crown', 22), 'Bliv vært'),
  );
}

const TYPE_ICON: Record<string, IconName> = { mest: 'bolt', hvem: 'users', udfordring: 'dice', aldrig: 'eye', regel: 'sparkles', drikhvis: 'glass', spiller: 'glass', hvemvar: 'question', giv: 'glass' };
let lastBunderKey = '';

/** Built-in card/rule texts follow the drinking level; custom (c-…) cards and drik hvis lines are shown as written. */
const BUILTIN_TEXTS = new Set(DEFAULT_CARDS.filter((c) => c.type !== 'drikhvis').map((c) => c.text));
const isBuiltin = (c: Card) => !c.id.startsWith('c-') && c.type !== 'drikhvis';
let lastCardKey = '';
let lastCardAt = 0;
let lastResultKey = '';
/** Length of the card flip-in animation (styles.css `flip-in`). */
const FLIP_MS = 460;

function resultBlock(ctx: RoomCtx, loserIds: string[], key: string): HTMLElement[] {
  const names = namesOf(ctx.snap, loserIds);
  // Confetti once per result, not on every re-render.
  if (names.length && key !== lastResultKey) setTimeout(() => confettiBurst(), 0);
  lastResultKey = key;
  const out: HTMLElement[] = [];
  if (loserIds.length) {
    out.push(h('div', { class: 'losers' }, ctx.snap.players.filter((p) => loserIds.includes(p.id)).map((p) => playerChip(p, { me: p.id === ctx.me }))));
  }
  out.push(h('div', { class: 'verdict' }, resultText(names, loserIds.length)));
  return out;
}

/** Host fallback on a "Del ud" card: confirm unless the giver is away or 45 s have passed. */
function givRandomBtn(ctx: RoomCtx): HTMLElement {
  const giver = ctx.snap.players.find((p) => p.id === ctx.snap.room.state.current?.giv?.playerId);
  return forceBtn(ctx, 'Del tilfældigt', () => ctx.actions.givRandom(), false, GIV_WAIT_MS, `${giver?.name ?? 'Spilleren'} har ikke delt ud endnu – del tilfældigt?`, !!giver?.away);
}

function cardScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const cur = st.current;
  if (!cur) return h('p', { class: 'hint center' }, 'Venter på næste kort…');
  const host = isHost(ctx.snap, ctx.me);
  const isMest = isVoteCard(cur.card.type);
  const result = st.phase === 'result' ? st.result : undefined;
  const key = `${st.round}:${cur.card.id}`;
  const fresh = key !== lastCardKey;
  lastCardKey = key;
  if (fresh) lastCardAt = performance.now();
  // A snapshot that arrives mid-flip rebuilds the card: keep the animation going from where it was
  // (negative delay) instead of cutting it off; afterwards the card is plain.
  const flipAge = performance.now() - lastCardAt;
  const flipping = flipAge < FLIP_MS;
  const tilt = (st.round % 2 ? ' tilt-l' : ' tilt-r') + (flipping ? ' flip' : '');
  if (cur.card.type === 'hvemvar') {
    const body = result ? hvemvarReveal(ctx) : hvemvarAnswering(ctx);
    const bar = result ? readyBar(ctx) : host ? hostButtons(ctx, forceBtn(ctx, 'Vis nu', () => ctx.actions.revealNow())) : null;
    return h('section', { class: 'game has-bar' }, h('p', { class: 'hint center' }, cardLabel(st)), body, rulesStrip(ctx), result ? readyInfo(ctx) : null, bar);
  }
  if (cur.card.type === 'giv') {
    const done = !!cur.giv?.split;
    const bar = done
      ? readyBar(ctx)
      : host
        ? hostButtons(ctx, givRandomBtn(ctx))
        : null;
    return h('section', { class: 'game has-bar' }, h('p', { class: 'hint center' }, cardLabel(st)), givScreen(ctx), rulesStrip(ctx), done ? readyInfo(ctx) : null, bar);
  }
  if (cur.card.type === 'spiller' && cur.spiller && cur.spiller.sips >= MAX_SIPS && key !== lastBunderKey) setTimeout(() => confettiBurst({ count: 160 }), 0);
  if (cur.card.type === 'spiller') lastBunderKey = key;
  const cardEl = cur.card.type === 'spiller'
    ? spillerCard(ctx, cur, tilt.trim())
    : h(
        'div',
        { class: `card card--${cur.card.type}` + (isMest && !result ? ' compact' : '') + (cur.text.length > LONG_TEXT ? ' long' : '') + tilt },
        h('div', { class: 'card-type' }, icon(TYPE_ICON[cur.card.type] ?? 'cards', 22), TYPE_LABELS[cur.card.type], isSpicy(cur.card) ? ' 🌶️' : isOffensive(cur.card) ? ' 😈' : null),
        h('div', { class: 'card-text' }, isBuiltin(cur.card) ? tx(ctx, cur.text) : cur.text),
        cur.card.type === 'drikhvis' ? h('div', { class: 'card-sub' }, 'Passer det på dig? Tag 1 tår – med det samme.') : null,
      );
  if (flipping && !fresh) cardEl.style.animationDelay = `-${Math.round(flipAge)}ms`;
  const voting = isMest && !result; // the names to vote on come before the rules
  const parts: (HTMLElement | HTMLElement[] | null)[] = [
    h('p', { class: 'hint center' }, cardLabel(st)),
    cardEl,
    voting ? null : rulesStrip(ctx),
  ];
  if (result) {
    parts.push(resultBlock(ctx, result.loserIds, `${key}:${result.loserIds.join(',')}`));
    parts.push(readyInfo(ctx), readyBar(ctx));
  } else if (isMest) {
    parts.push(voteBlock(ctx), rulesStrip(ctx));
    parts.push(
      host
        ? hostButtons(ctx, forceBtn(ctx, 'Vis nu', () => ctx.actions.showResult()))
        : waitingFor(ctx, 'Resultatet vises, når alle har stemt…'),
    );
  } else {
    parts.push(readyInfo(ctx), readyBar(ctx));
  }
  return h('section', { class: 'game has-bar' }, parts);
}

/** Longer card texts get the smaller size on short screens, so their end is not hidden behind "Klar ✓". */
const LONG_TEXT = 90;

function imposterScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const round = st.imposter;
  if (!round) return h('p', { class: 'hint center' }, '…');
  const host = isHost(ctx.snap, ctx.me);
  const head = h('div', { class: 'card card--imposter' }, h('div', { class: 'card-type' }, icon('mask', 22), 'Imposter'));

  if (st.phase === 'result') {
    const v = imposterView(ctx.snap)!;
    return h(
      'section',
      { class: 'game' },
      head,
      h('p', { class: 'center' }, `Imposter${v.imposterNames.length > 1 ? 'e' : ''}: `, h('strong', null, joinNames(v.imposterNames) || 'har forladt spillet')),
      h('p', { class: 'center' }, 'Ordet var: ', h('strong', null, v.word), ` (${v.category})`),
      v.votedOutNames.length ? h('p', { class: 'hint center' }, `Afstemningen pegede på ${joinNames(v.votedOutNames)}`) : null,
      h('div', { class: 'losers' }, ctx.snap.players.filter((p) => round.imposterIds.includes(p.id)).map((p) => playerChip(p, { me: p.id === ctx.me }))),
      h('div', { class: 'verdict' }, `${v.headline} 🍻`),
      readyInfo(ctx),
      readyBar(ctx),
    );
  }

  if (round.voting) {
    return h(
      'section',
      { class: 'game' },
      head,
      h('p', { class: 'center' }, round.imposterIds.length > 1
        ? `Stem på den, du mistænker mest – de ${round.imposterIds.length} med flest stemmer er ude`
        : 'Stem på den, du mistænker mest'),
      voteBlock(ctx),
      host ? h('div', { class: 'actions' }, forceBtn(ctx, 'Vis nu', () => ctx.actions.showResult())) : waitingFor(ctx, 'Resultatet vises, når alle har stemt…'),
    );
  }

  return h(
    'section',
    { class: 'game' },
    head,
    holdArea(roleFor(round, ctx.me).text),
    h('p', { class: 'center' }, 'Sig ét ord på skift – derefter afstemning'),
    readyInfo(ctx),
    h('div', { class: 'actions' }, readyButtons(ctx, 'Til afstemning nu', () => ctx.actions.startVoting())),
  );
}

export function gameScreen(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  if (st.phase === 'game') return miniGameScreen(ctx);
  if (st.imposter && (st.phase === 'imposter' || st.phase === 'result')) return imposterScreen(ctx);
  return cardScreen(ctx);
}
