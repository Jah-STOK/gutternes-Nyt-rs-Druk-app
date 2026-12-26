import type { CardType } from '../game/types';
import { DECK_KEY, MAX_TEXT, MIN_DECK, addCard, deleteCard, listCards, loadCustomCards } from '../net/cards';
import type { CustomRow } from '../net/cards';
import { composeHvemvar, displayAnswer, parseHvemvar } from '../game/hvemvar';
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
  ['hvemvar', 'Hvem var det?'],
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
  const answers = h('input', {
    type: 'text', maxlength: '90', autocomplete: 'off', placeholder: 'Fx: Kasper, KP, Kaptajn Kaos', 'aria-label': 'Rigtige svar (adskil med komma)',
  }) as HTMLInputElement;
  const answersBox = h('div', { hidden: true },
    h('label', { class: 'field-label' }, 'Rigtige svar (adskil med komma)'),
    answers,
    h('p', { class: 'hint' }, 'Alle skriver et navn på deres egen telefon. Stavefejl på ét bogstav godkendes. Første svar vises som det rigtige.'));
  const add = h('button', { class: 'big' }, icon('plus'), 'Tilføj kort');
  const pickers = PICKER.map(([t, label]) =>
    h('button', {
      class: 'ghost pick', 'aria-pressed': String(t === type),
      onclick: () => {
        type = t;
        answersBox.hidden = t !== 'hvemvar';
        text.placeholder = t === 'hvemvar' ? 'Spørgsmålet, fx: Hvem tabte sin telefon i toilettet?' : 'Skriv kortet…';
        pickers.forEach((b, i) => b.setAttribute('aria-pressed', String(PICKER[i][0] === t)));
      },
    }, label));
  const lock = h('button', { class: 'ghost' }, icon('logout'), 'Slå interne kort fra');
  const status = h('p', { class: 'hint center', role: 'status' });
  // Shown only while a deck is open on this phone.
  const onBox = h('section', { class: 'actions', hidden: true },
    h('p', { class: 'hint center' }, 'Interne kort er slået til på denne telefon og kommer med i spil, du er vært for.'),
    lock);
  const listBox = h('section', { class: 'actions', hidden: true }, h('h2', null, 'Jeres kort'), list);
  // Always visible: writing a card opens the deck with the typed password first.
  const writer = h(
    'section',
    { class: 'actions' },
    h('h2', null, 'Skriv et kort'),
    h('div', { class: 'pick-grid' }, pickers),
    text,
    answersBox,
    h('p', { class: 'hint' }, 'Brug {spiller} for en tilfældig person'),
    add,
  );
  const setOpen = (on: boolean) => { onBox.hidden = listBox.hidden = !on; };

  const busy = (b: boolean) => { open.disabled = add.disabled = b; };
  const run = async (fn: () => Promise<void>) => {
    error.textContent = '';
    busy(true);
    try { await fn(); } catch (e) { error.textContent = errorMessage(e); } finally { busy(false); }
  };

  const rowBody = (r: CustomRow): HTMLElement[] => {
    if (r.type !== 'hvemvar') return [h('span', null, r.text)];
    const p = parseHvemvar(r.text);
    return [h('span', null, p.question), h('span', { class: 'card-answers' }, `Svar: ${displayAnswer(p.answers) || '–'}`)];
  };
  const paint = (rows: CustomRow[]) => {
    current = rows;
    list.replaceChildren(
      ...(rows.length
        ? rows.map((r) =>
            h('li', { class: `card-row card-row--${r.type}` },
              h('div', null, h('b', { class: `tag ${r.type}` }, LABELS[r.type] ?? r.type), ...rowBody(r)),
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
        : [h('li', { class: 'hint' }, 'Ingen kort endnu – skriv jeres første interne joke ovenfor')]),
    );
  };
  const openDeck = async () => {
    const d = pass.value.trim();
    if (d.length < MIN_DECK) throw new Error('Skriv kortstokkens kodeord (mindst 10 tegn) først');
    const rows = await api.list(d);
    deck = d;
    localStorage.setItem(DECK_KEY, d);
    setOpen(true);
    status.textContent = '';
    paint(rows);
    void loadCustomCards();
  };
  const load = () => run(openDeck);

  open.addEventListener('click', () => void load());
  lock.addEventListener('click', () => {
    if (!confirm('Slå interne kort fra på denne telefon? Kortene bliver ikke slettet – skriv kodeordet igen for at slå dem til.')) return;
    localStorage.removeItem(DECK_KEY);
    deck = '';
    pass.value = '';
    setOpen(false);
    paint([]);
    error.textContent = '';
    status.textContent = 'Interne kort er slået fra ✓';
    void loadCustomCards();
  });
  add.addEventListener('click', () =>
    void run(async () => {
      if (!text.value.trim()) throw new Error('Skriv kortets tekst først');
      if (!deck || pass.value.trim() !== deck) await openDeck();
      const row = await api.add(deck, type, type === 'hvemvar' ? composeHvemvar(text.value, answers.value) : text.value);
      text.value = '';
      answers.value = '';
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
    status,
    onBox,
    writer,
    listBox,
    h('button', { class: 'ghost', onclick: opts.onBack }, icon('back'), 'Tilbage'),
  );
}
