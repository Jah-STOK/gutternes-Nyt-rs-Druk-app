import { eligible } from '../../game/presence';
import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { confettiBurst } from '../confetti';
import { hostBtn } from '../game';
import { answersFor, joinNames, myVote, namesOf, voteProgress, currentVotes } from '../viewModel';
import { cleanForsaet, forsaetOutcome, forsaetWriters, MAX_FORSAET, MAX_LEN, MIN_WRITERS } from '../../game/games/forsaet';
import type { RoomCtx } from '../types';
import type { ForsaetRound } from '../../game/games/types';
import { sp } from '../level';

let draft = '';
let draftRound = -1;
let lastRevealKey = '';

const head = (extra = '') => h('div', { class: 'card-type' }, icon('sparkles', 22), `Nytårsforsæt${extra}`);

function skriv(ctx: RoomCtx, host: boolean): HTMLElement[] {
  const st = ctx.snap.room.state;
  if (draftRound !== st.round) { draft = ''; draftRound = st.round; }
  const mine = answersFor(ctx.snap, st.round).find((a) => a.player_id === ctx.me);
  const writers = forsaetWriters(ctx.snap.answers, st.round, eligible(ctx.snap.players));
  const hadFocus = typeof document !== 'undefined' && document.activeElement?.classList.contains('forsaet-input');
  const input = h('textarea', {
    class: 'forsaet-input', maxlength: String(MAX_LEN), rows: '3', placeholder: 'Fx: Jeg vil holde op med at sige ja til én øl mere',
    'aria-label': 'Dit nytårsforsæt',
    oninput: (e: Event) => { draft = (e.target as HTMLTextAreaElement).value; },
  }) as HTMLTextAreaElement;
  input.value = draft || mine?.value || '';
  if (!draft && mine) draft = mine.value;
  if (hadFocus) setTimeout(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, 0);
  const send = h('button', {
    class: 'big',
    onclick: () => { const t = cleanForsaet(input.value); if (t) ctx.actions.answer(t); },
  }, icon('vote', 22), mine ? 'Opdater mit forsæt' : 'Send mit forsæt');
  const out: HTMLElement[] = [
    h('div', { class: 'card card--forsaet' },
      head(),
      h('div', { class: 'card-text' }, 'Skriv dit nytårsforsæt'),
      h('p', { class: 'hint', style: 'margin:6px 0 14px' }, 'Alle kan læse dem bagefter – og gætte, hvem der skrev hvad.'),
      input,
      h('p', { class: 'hint count' }, `${writers.length}/${Math.max(writers.length, eligible(ctx.snap.players).length)} har skrevet`)),
    send,
  ];
  if (mine) out.push(h('p', { class: 'hint center' }, 'Sendt – du kan stadig rette det'));
  if (writers.length > MAX_FORSAET) out.push(h('p', { class: 'hint center' }, `Maks ${MAX_FORSAET} forsæt bliver læst op`));
  if (host) {
    out.push(hostBtn(ctx, 'Gæt', () => ctx.actions.forsaetGaet(), 'big', writers.length < MIN_WRITERS, 'eye'));
    if (writers.length < MIN_WRITERS) out.push(h('p', { class: 'hint center' }, `Mindst ${MIN_WRITERS} skal have skrevet`));
  }
  return out;
}

function textOf(ctx: RoomCtx, g: ForsaetRound): { text: string; authorId: string } {
  const authorId = g.order[g.index];
  const a = ctx.snap.answers.find((x) => x.round === g.writeRound && x.player_id === authorId);
  return { text: a ? cleanForsaet(a.value) : '(forsættet er forsvundet)', authorId };
}

function gaet(ctx: RoomCtx, g: ForsaetRound, host: boolean): HTMLElement[] {
  const { text } = textOf(ctx, g);
  const mine = myVote(ctx.snap, ctx.me);
  const out: HTMLElement[] = [
    h('div', { class: 'card card--forsaet' },
      head(` ${g.index + 1}/${g.order.length}`),
      h('div', { class: 'card-text forsaet-text' }, `“${text}”`),
      h('p', { class: 'hint', style: 'margin-top:10px' }, 'Hvem skrev det? Stem på en – også på dig selv, hvis det er dit.')),
    h('div', { class: 'grid' },
      ctx.snap.players.map((p) => playerChip(p, { me: p.id === ctx.me, selected: mine === p.id, onClick: () => ctx.actions.vote(p.id) }))),
    h('p', { class: 'hint center' }, voteProgress(ctx.snap).text),
  ];
  if (host) out.push(hostBtn(ctx, 'Vis svar', () => ctx.actions.forsaetReveal(), 'big', false, 'eye'));
  return out;
}

function svar(ctx: RoomCtx, g: ForsaetRound, host: boolean): HTMLElement[] {
  const { text, authorId } = textOf(ctx, g);
  const author = ctx.snap.players.find((p) => p.id === authorId);
  const name = author?.name ?? 'Forfatteren';
  const votes = currentVotes(ctx.snap);
  const o = forsaetOutcome(authorId, votes);
  const key = `${ctx.snap.room.state.round}:${g.index}`;
  if (key !== lastRevealKey) setTimeout(() => confettiBurst(), 0);
  lastRevealKey = key;
  const drinkText = o.authorDrinks > 0
    ? `${name} drikker ${sp(ctx, o.authorDrinks)}`
    : votes.length === 0
      ? 'Ingen gættede – ingen drikker'
      : `Ingen gættede det – ${joinNames(namesOf(ctx.snap, o.wrongIds))} drikker`;
  const drinkers = o.authorDrinks > 0 ? (author ? [author] : []) : ctx.snap.players.filter((p) => o.wrongIds.includes(p.id));
  const out: HTMLElement[] = [
    h('div', { class: 'card card--forsaet reveal' },
      head(` ${g.index + 1}/${g.order.length}`),
      h('div', { class: 'card-text forsaet-text' }, `“${text}”`),
      author ? h('div', { class: 'losers one' }, playerChip(author, { me: author.id === ctx.me })) : null,
      h('div', { class: 'verdict-tag ok', style: 'margin-top:14px' }, `Det var ${name}!`),
      h('div', { class: 'card-text' }, drinkText)),
  ];
  if (drinkers.length > 1) out.push(h('div', { class: 'losers' }, drinkers.map((p) => playerChip(p, { me: p.id === ctx.me }))));
  if (host && g.index + 1 < g.order.length) {
    out.push(hostBtn(ctx, 'Næste forsæt', () => ctx.actions.forsaetNext(), 'big', false, 'next'));
  } else if (g.index + 1 >= g.order.length) {
    out.push(h('p', { class: 'hint center' }, 'Det var det sidste forsæt!'));
  }
  return out;
}

export function forsaetScreen(ctx: RoomCtx, g: ForsaetRound, host: boolean): HTMLElement[] {
  if (g.stage === 'skriv') return skriv(ctx, host);
  return g.stage === 'gaet' ? gaet(ctx, g, host) : svar(ctx, g, host);
}
