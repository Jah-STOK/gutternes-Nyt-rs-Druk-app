export type IconName =
  | 'menu' | 'crown' | 'users' | 'play' | 'next' | 'dice' | 'cards' | 'vote' | 'eye' | 'logout'
  | 'back' | 'trash' | 'plus' | 'sparkles' | 'glass' | 'mask'
  | 'waterfall' | 'rotate-cw' | 'rotate-ccw' | 'question' | 'bolt' | 'close' | 'cup' | 'volume' | 'volume-off' | 'share';

const NS = 'http://www.w3.org/2000/svg';

/** Static path data (stroke icons, 24×24 grid). Never built from user input. */
const PATHS: Record<IconName, string[]> = {
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  crown: ['M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z'],
  users: ['M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20', 'M10 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3', 'M15.5 5.2a3.5 3.5 0 0 1 0 6.6'],
  play: ['M7 4.5v15l12-7.5z'],
  next: ['M5 12h14', 'M13 6l6 6-6 6'],
  dice: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M8.5 8.5h.01', 'M15.5 8.5h.01', 'M12 12h.01', 'M8.5 15.5h.01', 'M15.5 15.5h.01'],
  cards: ['M8 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M4 7v13a1 1 0 0 0 1 1h11'],
  vote: ['M5 12l4.5 4.5L19 7'],
  eye: ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  back: ['M19 12H5', 'M11 18l-6-6 6-6'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  plus: ['M12 5v14', 'M5 12h14'],
  share: ['M12 3v12', 'M7 8l5-5 5 5', 'M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6'],
  sparkles: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z'],
  glass: ['M6 3h12l-1 8a5 5 0 0 1-10 0z', 'M12 16v5', 'M8 21h8'],
  mask: ['M3 6c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0v5c0 4-4 8-9 9-5-1-9-5-9-9z', 'M8 11h.01', 'M16 11h.01', 'M9 15c1.7 1.2 4.3 1.2 6 0'],
  waterfall: ['M4 4h16', 'M7 4v6', 'M12 4v10', 'M17 4v6', 'M5 20c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0', 'M7 13v2', 'M12 17v1', 'M17 13v2'],
  'rotate-cw': ['M21 12a9 9 0 1 1-3-6.7', 'M21 4v5h-5'],
  'rotate-ccw': ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5'],
  question: ['M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4', 'M12 18h.01'],
  bolt: ['M13 2L4 14h7l-1 8 9-12h-7z'],
  cup: ['M6 4h12l-1.6 15.2a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8z', 'M6.4 9h11.2'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  volume: ['M4 9h4l5-4v14l-5-4H4z', 'M16.5 8.5a5 5 0 0 1 0 7', 'M19 6a9 9 0 0 1 0 12'],
  'volume-off': ['M4 9h4l5-4v14l-5-4H4z', 'M17 9l5 6', 'M22 9l-5 6'],
};

export function icon(name: IconName, size = 24): SVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('icon');
  for (const d of PATHS[name]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
