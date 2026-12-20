import type { CardType } from '../game/types';
import { DECK_KEY, MAX_TEXT, MIN_DECK, addCard, deleteCard, listCards, loadCustomCards } from '../net/cards';
import type { CustomRow } from '../net/cards';
import { errorMessage, h } from './render';
import { icon } from './icons';

export interface CardsApi {
  list(deck: string): Promise<CustomRow[]>;
  add(deck: string, type: CardType, text: string): Promise<CustomRow>;
  del(deck: string, id: string): Promise<void>;
}

const realApi: CardsApi = { list: listCards, add: addCard, del: deleteCard };

export const PICKER: [CardType, string][] = [
  ['mest', 'Hvem er mest…'],
  ['hvem', 'Hvem i dette rum…?'],
  ['udfordring', 'Udfordring'],
  ['aldrig', 'Jeg har aldrig…'],
  ['regel', 'Regel'],
  ['drikhvis', 'Drik hvis…'],
];

const LABELS = Object.fromEntries(PICKER) as Record<string, string>;

export interface OurCardsOpts {
  onBack(): void;
  api?: CardsApi;
}

/** Built once and updated in place so typed text and focus survive. */
export function ourCardsScreen(opts: OurCardsOpts): HTMLElement {
  const api = opts.api ?? realApi;
  let deck = '';
  let type: CardType = 'mest';
  let current: CustomRow[] = [];

  const error = h('p', { class: 'error', role: 'alert' });
  const pass = h('input', {
    type: 'password', placeholder: 'Kortstokkens kodeord', autocomplete: 'off',
    'aria-label': 'Kodeord', value: localStorage.getItem(DECK_KEY) ?? '',
  });
  const open = h('button', { class: 'big' }, icon('eye'), 'Åbn kortstokken');
  const list = h('ul', { class: 'card-list' });
  const text = h('textarea', {
    rows: 3, maxlength: MAX_TEXT, placeholder: 'Skriv kortet…', 'aria-label': 'Kortets tekst',
  });
  const add = h('button', { class: 'big' }, icon('plus'), 'Tilføj kort');
  const pickers = PICKER.map(([t, label]) =>
    h('button', {
      class: 'ghost pick', 'aria-pressed': String(t === type),
      onclick: () => {
        type = t;
        pickers.forEach((b, i) => b.setAttribute('aria-pressed', String(PICKER[i][0] === t)));
      },
    }, label));
  const editor = h(
    'section',
    { class: 'actions', hidden: true },
    h('div', { class: 'pick-grid' }, pickers),
    text,
    h('p', { class: 'hint' }, 'Brug {spiller} for en tilfældig person'),
    add,
    h('h2', null, 'Jeres kort'),
    list,
  );

  const busy = (b: boolean) => { open.disabled = add.disabled = b; };
  const run = async (fn: () => Promise<void>) => {
    error.textContent = '';
    busy(true);
    try { await fn(); } catch (e) { error.textContent = errorMessage(e); } finally { busy(false); }
  };

  const paint = (rows: CustomRow[]) => {
    current = rows;
    list.replaceChildren(
      ...(rows.length
        ? rows.map((r) =>
            h('li', { class: `card-row card-row--${r.type}` },
              h('div', null, h('b', { class: `tag ${r.type}` }, LABELS[r.type] ?? r.type), h('span', null, r.text)),
              h('button', {
                class: 'ghost', onclick: (e: Event) => {
                  const btn = e.currentTarget as HTMLButtonElement;
                  if (btn.disabled || !confirm('Slet kortet?')) return;
                  btn.disabled = true;
                  void run(async () => {
                    try { await api.del(deck, r.id); } catch (err) { btn.disabled = false; throw err; }
                    paint(current.filter((x) => x.id !== r.id));
                  });
                },
              }, icon('trash', 20), 'Slet')))
        : [h('li', { class: 'hint' }, 'Ingen kort endnu – skriv jeres første internal joke ovenfor')]),
    );
  };
  const load = () =>
    run(async () => {
      const d = pass.value.trim();
      const rows = await api.list(d);
      deck = d;
      localStorage.setItem(DECK_KEY, d);
      editor.hidden = false;
      paint(rows);
      void loadCustomCards();
    });

  open.addEventListener('click', () => void load());
  add.addEventListener('click', () =>
    void run(async () => {
      const row = await api.add(deck, type, text.value);
      text.value = '';
      paint([...current, row]);
      void loadCustomCards();
    }));
  if (pass.value.length >= MIN_DECK) void load();

  return h(
    'main',
    { class: 'screen ourcards' },
    h('h1', null, 'Vores kort'),
    h('p', { class: 'hint center' }, 'Egne kort til jeres kortstok. Samme kodeord på alle telefoner.'),
    pass,
    h('p', { class: 'hint' }, 'Mindst 10 tegn – brug gerne tre ord, fx "kransekage-raket-gutter". Del det kun med vennerne.'),
    open,
    error,
    editor,
    h('button', { class: 'ghost', onclick: opts.onBack }, icon('back'), 'Tilbage'),
  );
}
