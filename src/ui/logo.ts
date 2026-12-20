/** Approved "Gutternes Nytår" logo (docs/brand/logo-kilde.html), built with createElementNS – no innerHTML. */
const NS = 'http://www.w3.org/2000/svg';
let seq = 0;

type A = Record<string, string | number>;
function s(tag: string, attrs: A = {}, ...kids: (SVGElement | null)[]): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  for (const k of kids) if (k) e.append(k);
  return e;
}
function text(attrs: A, str: string): SVGElement {
  const t = s('text', { class: 'logo-t', 'text-anchor': 'middle', ...attrs });
  t.textContent = str;
  return t;
}

export const RAY_COLORS = ['#FF5DA2', '#3DDBD9', '#FFD23F', '#9B5DE5'];

/** Ray triangles: n rays from radius r1 to r2 (same maths as the approved source). */
export function rayPaths(n: number, r1: number, r2: number): { d: string; fill: string }[] {
  const out: { d: string; fill: string }[] = [];
  const f = (x: number) => +x.toFixed(2);
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const w = (Math.PI / n) * 0.55;
    const d = `M${f(Math.cos(a) * r1)} ${f(Math.sin(a) * r1)} L${f(Math.cos(a - w) * r2)} ${f(Math.sin(a - w) * r2)} L${f(Math.cos(a + w) * r2)} ${f(Math.sin(a + w) * r2)}Z`;
    out.push({ d, fill: RAY_COLORS[i % RAY_COLORS.length] });
  }
  return out;
}

const SPARK = 'M0 -22 L6 -6 L22 0 L6 6 L0 22 L-6 6 L-22 0 L-6 -6Z';

export function logo(opts: { size?: 'lg' | 'sm' } = {}): SVGElement {
  const size = opts.size ?? 'lg';
  const id = `lg${++seq}`;
  const w = size === 'lg' ? 320 : 150;
  const svg = s('svg', {
    class: `logo logo--${size}`, viewBox: '0 0 640 470', width: w, height: Math.round((w * 470) / 640),
    role: 'img', 'aria-label': 'Gutternes Nytår',
  },
    s('defs', {},
      s('radialGradient', { id: `${id}-glow`, cx: '50%', cy: '50%', r: '50%' },
        s('stop', { offset: 0, 'stop-color': '#FFD23F', 'stop-opacity': 0.55 }),
        s('stop', { offset: 1, 'stop-color': '#FFD23F', 'stop-opacity': 0 })),
      s('linearGradient', { id: `${id}-gold`, x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: 0, 'stop-color': '#FFE680' }),
        s('stop', { offset: 0.55, 'stop-color': '#FFD23F' }),
        s('stop', { offset: 1, 'stop-color': '#F5A300' }))),
    s('g', { transform: 'translate(320 240)' },
      s('circle', { r: 200, fill: `url(#${id}-glow)` }),
      s('g', { class: 'logo-rays' }, ...rayPaths(24, 40, 225).map((r) => s('path', { d: r.d, fill: r.fill, opacity: 0.9 })))),
    s('g', { transform: 'rotate(-6 320 240)' },
      s('g', { transform: 'translate(320 112)' },
        s('path', { d: 'M-178 4 L-236 4 L-218 30 L-236 56 L-178 56 Z', fill: '#B8155F', stroke: '#120a2e', 'stroke-width': 5, 'stroke-linejoin': 'round' }),
        s('path', { d: 'M178 4 L236 4 L218 30 L236 56 L178 56 Z', fill: '#B8155F', stroke: '#120a2e', 'stroke-width': 5, 'stroke-linejoin': 'round' }),
        s('rect', { x: -200, y: -34, width: 400, height: 68, rx: 10, fill: '#120a2e', transform: 'translate(7 7)' }),
        s('rect', { x: -200, y: -34, width: 400, height: 68, rx: 10, fill: '#FF5DA2', stroke: '#120a2e', 'stroke-width': 5 }),
        text({ x: 0, y: 17, 'font-size': 48, 'letter-spacing': 7, fill: '#fff' }, 'GUTTERNES')),
      s('g', { transform: 'translate(320 345)' },
        text({ x: 0, y: 10, 'font-size': 150, 'letter-spacing': 2, fill: '#120a2e', stroke: '#120a2e', 'stroke-width': 16, 'stroke-linejoin': 'round' }, 'NYTÅR'),
        text({ x: 0, y: 0, 'font-size': 150, 'letter-spacing': 2, fill: `url(#${id}-gold)`, stroke: '#120a2e', 'stroke-width': 16, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, 'NYTÅR')),
      s('g', { fill: '#fff', stroke: '#120a2e', 'stroke-width': 3, 'stroke-linejoin': 'round' },
        s('path', { transform: 'translate(570 250) scale(1.1)', d: SPARK }),
        s('path', { transform: 'translate(70 330) scale(.8)', fill: '#3DDBD9', d: SPARK }),
        s('path', { transform: 'translate(540 410) scale(.6)', fill: '#FF5DA2', d: SPARK }))));
  return svg;
}
