import { createRoom, joinRoom } from '../net/room';
import { errorMessage, h } from './render';
import { icon } from './icons';
import { logo } from './logo';
import { seatKey } from '../seat';
import { updateSlot, versionText } from './version';

export const NAME_KEY = seatKey('gn_name');

export interface StartOpts {
  code?: string;
  message?: string;
  onEnter(code: string): void;
  onOurCards(): void;
}

/** Built once; never re-rendered from snapshots so typed text/focus survive. */
export function startScreen(opts: StartOpts): HTMLElement {
  const name = h('input', {
    type: 'text', placeholder: 'Dit navn', 'aria-label': 'Dit navn', maxlength: 14, autocomplete: 'nickname',
    value: localStorage.getItem(NAME_KEY) ?? '',
  });
  const code = h('input', {
    type: 'text', placeholder: 'Rumkode', 'aria-label': 'Rumkode', maxlength: 4, autocapitalize: 'characters',
    autocomplete: 'off', class: 'code-input', value: opts.code ?? '',
  });
  const error = h('p', { class: 'error', role: 'alert' }, opts.message ?? '');
  const create = h('button', { class: 'big ghost' }, icon('sparkles'), 'Opret spil');
  const join = h('button', { class: 'big' }, icon('users'), 'Deltag');

  const run = async (fn: () => Promise<string>) => {
    error.textContent = '';
    create.disabled = join.disabled = true;
    try {
      const n = name.value.trim();
      if (n) localStorage.setItem(NAME_KEY, n);
      opts.onEnter(await fn());
    } catch (e) {
      error.textContent = errorMessage(e);
      create.disabled = join.disabled = false;
    }
  };
  create.addEventListener('click', () => run(async () => (await createRoom(name.value)).code));
  join.addEventListener('click', () =>
    run(async () => {
      const c = code.value.trim().toUpperCase();
      if (c.length !== 4) throw new Error('Skriv rumkoden (4 bogstaver)');
      await joinRoom(c, name.value);
      return c;
    }),
  );

  return h(
    'main',
    { class: 'screen start' },
    h('div', { class: 'hero' }, logo({ size: 'lg' }), h('h1', { class: 'sr-only' }, 'Gutternes Nytår')),
    h('p', { class: 'hint center' }, 'Drukspil til nytår – alle på hver sin telefon'),
    updateSlot(),
    name,
    code,
    join,
    error,
    h('p', { class: 'hint center' }, 'eller start et nyt spil'),
    create,
    h('button', { class: 'ghost', onclick: opts.onOurCards }, icon('cards'), 'Vores kort'),
    versionText(),
  );
}
