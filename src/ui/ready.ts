import { forceNeedsConfirm, readyProgress } from '../game/advance';
import { h } from './render';
import { initials, playerColor } from './chips';
import type { RoomCtx } from './types';

/** When each screen was first drawn on this phone (the host's fallback asks for a confirm during the first 15 s). */
const shownAt = new Map<string, number>();

function firstShown(key: string, now = Date.now()): number {
  let t = shownAt.get(key);
  if (t === undefined) {
    if (shownAt.size > 60) shownAt.clear();
    t = now;
    shownAt.set(key, t);
  }
  return t;
}

/** Host's small secondary button ("Gå videre nu" / "Vis nu"): works any time, but asks first during the first 15 s. */
export function forceBtn(
  ctx: RoomCtx, label: string, fn: () => void, off = false, waitMs = 15_000,
  question = 'Ikke alle er klar endnu – gå videre alligevel?', skipConfirm = false,
): HTMLElement {
  const st = ctx.snap.room.state;
  const key = `${ctx.code}:${st.round}:${st.phase}:${label}`;
  const t = firstShown(key);
  return h('button', {
    class: 'ghost force-btn', disabled: off || !!ctx.busy,
    onclick: () => {
      if (!skipConfirm && forceNeedsConfirm(t, Date.now(), waitMs) && !confirm(question)) return;
      fn();
    },
  }, ctx.busy ? 'Vent…' : label);
}

/** Keeps a button in sight: it floats at the bottom of the screen until its place in the page is reached (.ready-dock in styles.css). */
export const floating = (btn: HTMLElement): HTMLElement => h('div', { class: 'ready-dock' }, btn);

/** "Klar: 4/7" plus who is still missing. */
export function readyInfo(ctx: RoomCtx): HTMLElement {
  const p = readyProgress(ctx.snap.players, ctx.snap.ready ?? [], ctx.snap.room.state.round);
  return h('div', { class: 'ready-info', 'aria-live': 'polite' },
    h('p', { class: 'hint center ready-count' }, p.text),
    p.missing.length
      ? h('div', { class: 'ready-missing' },
          p.missing.map((m) =>
            h('span', { class: 'ready-who', title: m.name },
              h('span', { class: 'avatar', style: `background:${playerColor(m.id)}` }, initials(m.name)),
              h('span', { class: 'ready-name' }, m.name))))
      : null);
}

/** A second, impatient tap right after "Klar" must not undo it. */
const UNDO_AFTER_MS = 1500;
let onKey = '';
let onAt = 0;

/** Big "Klar ✓" toggle for everybody; the host also gets the fallback button. */
export function readyButtons(ctx: RoomCtx, forceLabel = 'Gå videre nu', forceFn: () => void = () => ctx.actions.advanceNow(), label = 'Klar ✓'): HTMLElement[] {
  const round = ctx.snap.room.state.round;
  const mine = (ctx.snap.ready ?? []).some((r) => r.player_id === ctx.me && r.round === round);
  const key = `${ctx.code}:${round}`;
  if (!mine) {
    if (onKey === key) onKey = '';
  } else if (onKey !== key) {
    onKey = key;
    onAt = Date.now();
  }
  const btn = h('button', {
    class: 'big ready-btn' + (mine ? ' on' : ''), 'aria-pressed': String(mine),
    onclick: () => { if (!mine || Date.now() - onAt >= UNDO_AFTER_MS) ctx.actions.setReady(!mine); },
  }, mine
    ? [h('span', null, 'Venter på de andre…'), h('small', null, 'tryk for at fortryde')]
    : label);
  const isHost = ctx.snap.room.host_id === ctx.me;
  const dock = floating(btn);
  return isHost ? [dock, forceBtn(ctx, forceLabel, forceFn)] : [dock];
}

/** Info + action row for mini-game screens (the host's row moves into the sticky bar). */
export function readyParts(ctx: RoomCtx, label?: string): HTMLElement[] {
  return [readyInfo(ctx), h('div', { class: 'actions' }, readyButtons(ctx, undefined, undefined, label))];
}
