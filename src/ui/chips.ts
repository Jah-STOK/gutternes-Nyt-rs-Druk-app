import type { Player } from '../game/types';
import { h } from './render';
import { icon } from './icons';

function hash(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

/** Deterministic avatar colour. Lightness 26% keeps white text ≥ 4.5:1 for every hue (checked in chips.test.ts). */
export const AVATAR_SAT = 62;
export const AVATAR_LIGHT = 26;

export function playerColor(id: string): string {
  // Multiply by a prime so near-identical ids (p1, p2…) spread over the hue wheel.
  const hue = (hash(id) * 137) % 360;
  return `hsl(${hue} ${AVATAR_SAT}% ${AVATAR_LIGHT}%)`;
}

/** 1–2 uppercase letters: first letters of hyphen/space-separated parts, else first two letters. */
export function initials(name: string): string {
  const parts = name.trim().split(/[\s-]+/).filter(Boolean);
  const s = parts.length >= 2 ? parts[0][0] + parts[1][0] : (parts[0] ?? '?').slice(0, 2);
  return s.toLocaleUpperCase('da');
}

export interface ChipOpts {
  me?: boolean;
  host?: boolean;
  selected?: boolean;
  onClick?: () => void;
}

/** Player avatar + name. A button when onClick is given (vote grids), else a plain div (lobby). */
export function playerChip(p: Player, opts: ChipOpts = {}): HTMLElement {
  const cls = ['chip']
    .concat(opts.onClick ? 'pbtn' : [])
    .concat(opts.me ? 'me' : [])
    .concat(opts.selected ? 'sel' : [])
    .join(' ');
  const avatar = h('span', { class: 'avatar', style: `background:${playerColor(p.id)}` }, initials(p.name));
  const kids = [
    avatar,
    h('span', { class: 'chip-name', title: p.name }, p.name),
    opts.host ? h('span', { class: 'chip-crown', title: 'Vært' }, icon('crown', 18)) : null,
  ];
  if (opts.onClick) {
    return h('button', { class: cls, 'aria-pressed': String(!!opts.selected), onclick: opts.onClick }, kids);
  }
  return h('div', { class: cls }, kids);
}
