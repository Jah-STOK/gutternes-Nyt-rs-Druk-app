import { SUIT_SYMBOL, isRed, rankOf, suitOf } from '../../game/games/cards52';
import { h } from '../render';

const SUIT_NAME: Record<string, string> = { S: 'Spar', H: 'Hjerter', D: 'Ruder', C: 'Klør' };
const RANK_NAME: Record<string, string> = { A: 'es', J: 'knægt', Q: 'dame', K: 'konge' };
/** Danish spoken label: 'SK' → 'Spar konge', 'H10' → 'Hjerter 10'. */
export function cardLabel(code: string): string {
  const r = rankOf(code);
  return `${SUIT_NAME[suitOf(code)]} ${RANK_NAME[r] ?? r}`;
}

/** CSS-drawn playing card. Codes: 'H10', 'SA', 'DK', 'C7'. `back` shows the gold card back. */
export function playingCard(code: string, opts: { back?: boolean; flip?: boolean } = {}): HTMLElement {
  const cls = ['pcard', opts.flip ? 'pcard-flip' : ''];
  if (opts.back) {
    return h('div', { class: [...cls, 'pcard-back'].filter(Boolean).join(' '), role: 'img', 'aria-label': 'Kort med bagsiden opad' },
      h('span', { class: 'pcard-back-mark', 'aria-hidden': 'true' }, '♠'));
  }
  const rank = rankOf(code);
  const sym = SUIT_SYMBOL[suitOf(code)];
  const corner = (extra: string) =>
    h('span', { class: `pcard-corner ${extra}`, 'aria-hidden': 'true' }, h('b', null, rank), h('i', null, sym));
  return h('div', { class: [...cls, isRed(code) ? 'pcard-red' : 'pcard-black'].filter(Boolean).join(' '), role: 'img', 'aria-label': cardLabel(code) },
    corner('tl'), h('span', { class: 'pcard-pip', 'aria-hidden': 'true' }, sym), corner('br'));
}
