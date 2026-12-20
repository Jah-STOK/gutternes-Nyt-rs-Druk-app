import { h } from './render';
import { icon } from './icons';

/** Shown to everybody when the host has ended the game (room deleted). `onHome` goes to the start screen. */
export function endedScreen(onHome: () => void = () => location.reload()): HTMLElement {
  return h('main', { class: 'screen ended' },
    h('div', { class: 'card card--ended' },
      h('div', { class: 'card-text' }, 'Spillet er slut – tak for i aften 🎆')),
    h('p', { class: 'hint center' }, 'Rummet er slettet – der er ingen oplysninger tilbage.'),
    h('button', { class: 'big', onclick: onHome }, icon('back', 22), 'Til forsiden'));
}
