export type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown> | null;

/** Tiny hyperscript helper: h('button', { class: 'x', onclick: fn }, 'Tekst'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el: HTMLElement, children: Child[]): void {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

/** Short message at the bottom of the screen (errors from network actions). */
export function flash(msg: string): void {
  const t = h('div', { class: 'toast', role: 'alert' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

/** What browsers say when the network is gone (Chrome, Safari, Firefox) or our own timeout gave up. */
const OFFLINE = /failed to fetch|load failed|networkerror|aborterror|aborted/i;

export function errorMessage(e: unknown): string {
  if (e instanceof Error && OFFLINE.test(`${e.name} ${e.message}`)) return 'Ingen forbindelse – prøv igen';
  return e instanceof Error && e.message ? e.message : 'Noget gik galt, prøv igen';
}
