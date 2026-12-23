import { eligible } from '../../game/presence';
import { ALL_KINDS, gameBlockReason, gameLabel, minPlayers } from '../../game/games/framework';
import type { GameKind } from '../../game/games/types';
import { h } from '../render';
import { stopConfetti } from '../confetti';
import { icon, type IconName } from '../icons';
import type { RoomCtx } from '../types';
import { autoSettingsPanel } from './autosettings';

export const GAME_ICON: Record<GameKind, IconName> = {
  vandfald: 'waterfall',
  kongen: 'crown',
  rodsort: 'cards',
  sandhed: 'question',
  forsaet: 'sparkles',
  quiz: 'glass',
  tosandheder: 'mask',
  flipcup: 'cup',
  drikhvis: 'glass',
};

let open = false;
let openPhase = '';

/** A card and its result have the same menu, so the host can keep choosing while the game moves on behind it. */
export const menuStaysOpen = (was: string, now: string): boolean => was === now || [was, now].every((p) => p === 'card' || p === 'result');

/** Keeps the sheet's open flag honest: closed when the viewer is not host or a game started or ended. */
export function syncMenu(host: boolean, phase: string): void {
  if (!host || !menuStaysOpen(openPhase, phase)) open = false;
  openPhase = phase;
}

/** Host "Lege" button plus the bottom sheet that lists all games. Returns [button, sheet]. */
export function gameMenu(ctx: RoomCtx): HTMLElement[] {
  const n = eligible(ctx.snap.players).length;
  const sheet = h('div', { class: 'sheet-wrap', hidden: !open });
  const setOpen = (v: boolean) => { open = v; sheet.hidden = !v; if (v) stopConfetti(); };
  const rows = ALL_KINDS.map((kind) => {
    const reason = gameBlockReason(kind, n);
    return h(
      'button',
      {
        class: 'game-row',
        disabled: !!reason || !!ctx.busy,
        onclick: () => { setOpen(false); ctx.actions.playGame(kind); },
      },
      h('span', { class: 'game-ico' }, icon(GAME_ICON[kind], 28)),
      h('span', { class: 'game-info' },
        h('strong', null, gameLabel(kind)),
        h('small', null, reason ?? `Fra ${minPlayers(kind)} spillere`)),
    );
  });
  sheet.append(
    h('div', { class: 'sheet-bg', onclick: () => setOpen(false) }),
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Lege' },
      h('div', { class: 'sheet-head' },
        h('h2', null, 'Vælg en leg'),
        h('button', { class: 'ghost sheet-x', 'aria-label': 'Luk', onclick: () => setOpen(false) }, icon('close', 24))),
      h('div', { class: 'game-list' }, rows),
      autoSettingsPanel(ctx)),
  );
  const btn = h('button', { class: 'ghost', disabled: !!ctx.busy, onclick: () => setOpen(true) }, icon('dice', 22), 'Lege');
  return [btn, sheet];
}
