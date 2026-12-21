import qrcode from 'qrcode-generator';
import { h, flash } from './render';
import { icon } from './icons';
import { isNativeApp } from '../native';
import { WEB_URL } from '../config';

const SVG_NS = 'http://www.w3.org/2000/svg';
const QUIET = 4;

/** Where a room is joined: the app root with ?r=CODE (works on GitHub Pages and locally). */
export function joinUrl(code: string): string {
  // Inside the phone app location.origin is the app itself (localhost): point the QR code at the public website.
  const root = isNativeApp() ? WEB_URL : `${location.origin}${import.meta.env.BASE_URL}`;
  return `${root}?r=${encodeURIComponent(code)}`;
}

/** Pure part: path data + side length (modules incl. quiet zone). Error correction M. */
export function qrModel(text: string): { d: string; total: number } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.isDark(r, c)) { c++; continue; }
      const start = c;
      while (c < n && qr.isDark(r, c)) c++;
      d += `M${start + QUIET} ${r + QUIET}h${c - start}v1h-${c - start}z`;
    }
  }
  return { d, total: n + QUIET * 2 };
}

/** QR as a crisp inline SVG: dark modules on white, 4-module quiet zone. Built with createElementNS only. */
export function qrSvg(text: string, sizePx: number): SVGElement {
  const { d, total } = qrModel(text);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(total));
  bg.setAttribute('height', String(total));
  bg.setAttribute('fill', '#fff');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#120a2e');
  svg.append(bg, path);
  return svg;
}

/** QR with role="img" + aria-label, sized by CSS (width: 100%) inside a white card. */
export function qrCard(code: string, cls = ''): HTMLElement {
  const svg = qrSvg(joinUrl(code), 240);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `QR-kode til rum ${code}`);
  return h('div', { class: `qr-card ${cls}`.trim() }, svg);
}

/** "Del link": native share sheet if available, else clipboard with a 2 s "Kopieret ✓" label. */
export function shareButton(code: string): HTMLButtonElement {
  const label = h('span', null, 'Del link');
  const btn = h('button', { class: 'ghost share-btn', type: 'button' }, icon('share', 22), label);
  let timer: ReturnType<typeof setTimeout> | undefined;
  btn.addEventListener('click', async () => {
    const url = joinUrl(code);
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Gutternes Nytår', text: `Kom med i rum ${code}`, url }); } catch { /* cancelled */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      flash(url);
      return;
    }
    label.textContent = 'Kopieret ✓';
    btn.setAttribute('aria-live', 'polite');
    clearTimeout(timer);
    timer = setTimeout(() => { label.textContent = 'Del link'; }, 2000);
  });
  return btn;
}

let overlay: HTMLElement | null = null;

export function closeQrOverlay(): void {
  overlay?.dispatchEvent(new Event('gn-close'));
}

/** Full-screen sheet with the big QR. Lives on <body>, so room re-renders never destroy it. */
export function openQrOverlay(code: string): void {
  if (overlay) return;
  const opener = document.activeElement as HTMLElement | null;
  const close = h('button', { class: 'qr-close', type: 'button' }, 'Luk');
  const root = h('div', { class: 'qr-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': `QR-kode til rum ${code}` },
    h('div', { class: 'qr-overlay-bg' }),
    h('div', { class: 'qr-sheet' },
      h('p', { class: 'qr-title' }, 'Scan for at deltage'),
      qrCard(code, 'qr-big'),
      h('div', { class: 'code qr-code' }, code),
      shareButton(code),
      close));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); done(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll<HTMLElement>('button')];
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  function done(): void {
    document.removeEventListener('keydown', onKey);
    root.remove();
    overlay = null;
    document.body.classList.remove('qr-open');
    opener?.focus?.();
  }
  root.addEventListener('gn-close', done);
  root.querySelector('.qr-overlay-bg')!.addEventListener('click', done);
  close.addEventListener('click', done);
  document.addEventListener('keydown', onKey);
  document.body.append(root);
  document.body.classList.add('qr-open');
  overlay = root;
  close.focus();
}
