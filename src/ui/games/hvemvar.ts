import { eligible } from '../../game/presence';
import './cardtypes.css';
import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { confettiBurst } from '../confetti';
import { answersFor } from '../viewModel';
import { HVEMVAR_SIPS, displayAnswer, hvemvarOutcome, matchesAnswer, parseHvemvar } from '../../game/hvemvar';
import { sp } from '../level';
import type { RoomCtx } from '../types';

export const MAX_GUESS = 40;
let draft = '';
let draftRound = '';
let lastReveal = '';

const head = () => h('div', { class: 'card-type' }, icon('question', 22), 'Hvem var det?');

/** Everyone types a name; host sees the count. Returns the card + form + progress (host bar is added by the caller). */
export function hvemvarAnswering(ctx: RoomCtx): HTMLElement[] {
  const st = ctx.snap.room.state;
  const cur = st.current!;
  const { question } = parseHvemvar(cur.text);
  if (draftRound !== `${ctx.code}:${st.round}`) { draft = ''; draftRound = `${ctx.code}:${st.round}`; }
  const answers = answersFor(ctx.snap, st.round);
  const here = eligible(ctx.snap.players);
  const mine = answers.find((a) => a.player_id === ctx.me)?.value;
  const hadFocus = typeof document !== 'undefined' && document.activeElement?.classList.contains('hv-input');
  const input = h('input', {
    class: 'hv-input', type: 'text', maxlength: String(MAX_GUESS), autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'send',
    placeholder: 'Skriv et navn…', 'aria-label': 'Dit svar',
    oninput: (e: Event) => { draft = (e.target as HTMLInputElement).value; },
    onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); send(); } },
  }) as HTMLInputElement;
  const send = () => {
    const t = input.value.trim().slice(0, MAX_GUESS);
    if (t) void ctx.actions.answer(t);
  };
  input.value = draft || mine || '';
  if (!draft && mine) draft = mine;
  if (hadFocus) setTimeout(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, 0);
  return [
    h('div', { class: 'card card--hvemvar' }, head(), h('div', { class: 'card-text hv-q' }, question)),
    h('form', { class: 'hv-form', onsubmit: (e: Event) => { e.preventDefault(); send(); } },
      input,
      h('button', { class: 'big hv-send', type: 'submit' }, icon('vote', 22), mine ? 'Opdater' : 'Send')),
    mine !== undefined
      ? h('p', { class: 'hint center hv-sent' }, h('strong', null, 'Sendt ✓'), ` – du skrev “${mine}”. Du kan stadig ændre det`)
      : h('p', { class: 'hint center' }, 'Skriv navnet og tryk Send'),
    h('p', { class: 'hint center' }, `${Math.min(answers.length, here.length)}/${here.length} har svaret`),
  ];
}

/** Answers are locked in state at reveal; late taps don't count. */
export function hvemvarReveal(ctx: RoomCtx): HTMLElement[] {
  const st = ctx.snap.room.state;
  const cur = st.current!;
  const { question, answers } = parseHvemvar(cur.text);
  const locked = cur.answers ?? {};
  // Same players as the host counted (present ones, plus anyone who answered).
  const ids = ctx.snap.players.filter((p) => !p.away || locked[p.id] !== undefined).map((p) => p.id);
  const o = hvemvarOutcome(locked, answers, ids);
  const key = `${st.round}:${cur.card.id}`;
  if (o.right.length && key !== lastReveal) setTimeout(() => confettiBurst(), 0);
  lastReveal = key;
  const rows = ctx.snap.players.filter((p) => ids.includes(p.id)).map((p) => {
    const g = locked[p.id];
    const ok = matchesAnswer(g ?? '', answers);
    return h('li', { class: 'hv-row ' + (ok ? 'ok' : 'no') },
      h('span', { class: 'hv-mark', 'aria-label': ok ? 'Rigtigt' : 'Forkert' }, ok ? '✓' : '✗'),
      h('span', { class: 'hv-who' }, h('strong', null, p.name), h('span', { class: 'hv-guess' }, g ? ` “${g}”` : ' – intet svar')));
  });
  const drinkIds = st.result?.loserIds ?? o.drinkers;
  const drinkers = ctx.snap.players.filter((p) => drinkIds.includes(p.id));
  return [
    h('div', { class: 'card card--hvemvar reveal' }, head(),
      h('div', { class: 'card-text hv-q' }, question),
      h('div', { class: 'hv-answer' }, h('small', null, 'Rigtigt svar'), h('strong', null, displayAnswer(answers) || '–'))),
    h('ul', { class: 'hv-list' }, rows),
    drinkers.length
      ? h('div', { class: 'rules' },
          h('strong', { class: 'rules-title' }, icon('glass', 20), `Drikker ${sp(ctx, HVEMVAR_SIPS)}:`),
          h('div', { class: 'losers', style: 'margin-top:10px' }, drinkers.map((p) => playerChip(p, { me: p.id === ctx.me }))))
      : h('div', { class: 'verdict' }, 'Alle havde ret! 🎉'),
  ];
}
