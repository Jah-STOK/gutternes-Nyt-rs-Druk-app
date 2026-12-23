import './cardtypes.css';
import { h } from '../render';
import { icon } from '../icons';
import { floating } from '../ready';
import { initials, playerColor } from '../chips';
import { answersFor } from '../viewModel';
import { encodeSplit, parseSplit, splitList } from '../../game/giv';
import type { RoomCtx } from '../types';

let draft: Record<string, number> = {};
let draftRound = '';

const head = () => h('div', { class: 'card-type' }, icon('glass', 22), 'Del ud');
const tår = (n: number) => `${n} tår`;

function avatar(id: string, name: string): HTMLElement {
  return h('span', { class: 'avatar', style: `background:${playerColor(id)}` }, initials(name));
}

/** Result: "Søren 2 tår · Mikkel 1 tår" as a list, same on every phone. */
function resultList(ctx: RoomCtx, split: Record<string, number>): HTMLElement {
  const rows = splitList(split, ctx.snap.players);
  return h('ul', { class: 'giv-result' }, rows.map((r) =>
    h('li', { class: 'giv-res' + (r.id === ctx.me ? ' me' : '') }, avatar(r.id, r.name), h('span', { class: 'giv-name' }, r.name), h('strong', null, tår(r.sips)))));
}

/** Everything between the card and the host/ready bar of a "Del ud" card. */
export function givScreen(ctx: RoomCtx): HTMLElement[] {
  const st = ctx.snap.room.state;
  const giv = st.current!.giv;
  const parts: HTMLElement[] = [];
  const giver = ctx.snap.players.find((p) => p.id === giv?.playerId);
  if (!giv) return [h('div', { class: 'card card--giv' }, head(), h('div', { class: 'card-text' }, st.current!.text))];
  const name = giver?.name ?? 'Nogen';
  const mine = giv.playerId === ctx.me;

  if (giv.split) {
    return [
      h('div', { class: 'card card--giv reveal' }, head(), h('div', { class: 'card-text' }, `${name} delte ${tår(giv.sips)} ud`)),
      resultList(ctx, giv.split),
    ];
  }
  if (!mine) {
    return [
      h('div', { class: 'card card--giv' }, head(), h('div', { class: 'card-text' }, `${name} deler ${tår(giv.sips)} ud…`)),
      h('p', { class: 'hint center' }, giver?.away ? `${name} er væk – værten kan dele tilfældigt` : `Venter på ${name}…`),
    ];
  }

  // The giver: steppers per other player; the whole row set is updated in place so a snapshot never wipes the draft.
  if (draftRound !== `${ctx.code}:${st.round}`) { draft = {}; draftRound = `${ctx.code}:${st.round}`; }
  const others = ctx.snap.players.filter((p) => p.id !== ctx.me);
  // A receiver who left can't be adjusted any more: drop them from the draft.
  for (const id of Object.keys(draft)) if (!others.some((p) => p.id === id)) delete draft[id];
  const sentRow = answersFor(ctx.snap, st.round).find((a) => a.player_id === ctx.me);
  const sent = !!sentRow && !!parseSplit(sentRow.value, ctx.snap.players, ctx.me, giv.sips);
  const total = () => Object.values(draft).reduce((a, b) => a + b, 0);
  const left = h('p', { class: 'giv-left', 'aria-live': 'polite' });
  const send = h('button', { class: 'big giv-send', disabled: true }, 'Del ud') as HTMLButtonElement;
  const rows: { id: string; n: HTMLElement; minus: HTMLButtonElement; plus: HTMLButtonElement }[] = [];
  const refresh = () => {
    const rest = giv.sips - total();
    left.textContent = rest === 0 ? 'Alle er delt ud – tryk Del ud' : `${rest} tilbage`;
    left.classList.toggle('done', rest === 0);
    send.disabled = rest !== 0 || sent;
    for (const r of rows) {
      const n = draft[r.id] ?? 0;
      r.n.textContent = String(n);
      r.minus.disabled = n === 0 || sent;
      r.plus.disabled = rest === 0 || sent;
    }
  };
  const step = (id: string, d: number) => {
    const n = (draft[id] ?? 0) + d;
    if (n < 0 || total() + d > giv.sips) return;
    draft[id] = n;
    refresh();
  };
  const list = h('ul', { class: 'giv-list' }, others.map((p) => {
    const n = h('span', { class: 'giv-n', 'aria-live': 'polite' }, '0');
    const minus = h('button', { class: 'giv-step', 'aria-label': `Én tår mindre til ${p.name}`, onclick: () => step(p.id, -1) }, '−') as HTMLButtonElement;
    const plus = h('button', { class: 'giv-step', 'aria-label': `Én tår mere til ${p.name}`, onclick: () => step(p.id, 1) }, '+') as HTMLButtonElement;
    rows.push({ id: p.id, n, minus, plus });
    return h('li', { class: 'giv-row' + (p.away ? ' away' : '') }, avatar(p.id, p.name), h('span', { class: 'giv-name' }, p.name), minus, n, plus);
  }));
  send.onclick = () => {
    if (total() !== giv.sips) return;
    void ctx.actions.answer(encodeSplit(draft));
  };
  refresh();
  parts.push(
    h('div', { class: 'card card--giv' }, head(), h('div', { class: 'card-text' }, `Du må dele ${tår(giv.sips)} ud!`)),
    left, list, floating(send),
    sent ? h('p', { class: 'hint center' }, 'Sendt ✓ – de drikker snart') : null as unknown as HTMLElement,
  );
  return parts.filter(Boolean);
}
