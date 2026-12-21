import { eligible } from '../../game/presence';
import './autosettings.css';
import { h } from '../render';
import { ALL_KINDS, gameLabel, minPlayers } from '../../game/games/framework';
import {
  GAME_CHANCE, IMPOSTER_CHANCE, LEVELS, LEVEL_LABEL, enabledGames, gameChance, imposterChance, levelOf, type Level,
} from '../../game/autoplay';
import type { GameKind } from '../../game/games/types';
import { DRINK_LEVELS, DRINK_LEVEL_LABEL, drinkLevel } from '../../game/sips';
import { isHost } from '../viewModel';
import type { RoomCtx } from '../types';

/** Flip a switch row in place so its CSS transition plays now; the re-render that follows shows the same state. */
function flipSwitch(el: HTMLElement): void {
  const on = el.getAttribute('aria-checked') !== 'true';
  el.setAttribute('aria-checked', String(on));
  el.classList.toggle('on', on);
}
/** Move the highlight in a segmented control at once. */
function pickSeg(el: HTMLElement): void {
  el.parentElement?.querySelectorAll('.auto-seg-btn').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
  el.classList.add('on');
  el.setAttribute('aria-checked', 'true');
}

function segmented(ctx: RoomCtx, label: string, current: Level, table: Record<Level, number>, key: 'autoChance' | 'imposterChance'): HTMLElement {
  return h('div', { class: 'auto-seg', role: 'radiogroup', 'aria-label': label },
    LEVELS.map((l) =>
      h('button', {
        class: 'auto-seg-btn' + (l === current ? ' on' : ''),
        role: 'radio',
        'aria-checked': String(l === current),
        disabled: !!ctx.busy,
        onclick: (e: Event) => { if (l !== current) { pickSeg(e.currentTarget as HTMLElement); ctx.actions.setAutoSettings({ [key]: table[l] }); } },
      }, LEVEL_LABEL[l])));
}

function levelSeg(ctx: RoomCtx, current: ReturnType<typeof drinkLevel>): HTMLElement {
  return h('div', { class: 'auto-seg auto-seg--3', role: 'radiogroup', 'aria-label': 'Drikkeniveau' },
    DRINK_LEVELS.map((l) =>
      h('button', {
        class: 'auto-seg-btn' + (l === current ? ' on' : ''),
        role: 'radio',
        'aria-checked': String(l === current),
        disabled: !!ctx.busy,
        onclick: (e: Event) => { if (l !== current) { pickSeg(e.currentTarget as HTMLElement); ctx.actions.setAutoSettings({ level: l }); } },
      }, DRINK_LEVEL_LABEL[l])));
}

/** Host: "Automatiske lege" controls. Others: one-line read-only summary. */
export function autoSettingsPanel(ctx: RoomCtx): HTMLElement {
  const st = ctx.snap.room.state;
  const gl = levelOf(gameChance(st.settings), GAME_CHANCE);
  const il = levelOf(imposterChance(st.settings), IMPOSTER_CHANCE);
  const dl = drinkLevel(st.settings);
  if (!isHost(ctx.snap, ctx.me)) {
    return h('p', { class: 'hint center auto-sum' }, `Lege og imposter dukker op tilfældigt – lege: ${LEVEL_LABEL[gl]}, imposter: ${LEVEL_LABEL[il]} · drikkeniveau: ${DRINK_LEVEL_LABEL[dl]}${st.settings?.spicy ? ' · spicy 🌶️' : ''}${st.settings?.offensive ? ' · offensiv 😈' : ''}`);
  }
  const optRow = (key: 'spicy' | 'offensive', title: string, sub: string) => {
    const on = !!st.settings?.[key];
    return h('button', {
      class: 'auto-row' + (on ? ' on' : ''),
      role: 'switch',
      'aria-checked': String(on),
      disabled: !!ctx.busy,
      onclick: (e: Event) => { flipSwitch(e.currentTarget as HTMLElement); ctx.actions.setAutoSettings((cur) => ({ [key]: !cur?.[key] })); },
    },
    h('span', { class: 'auto-label' }, h('strong', null, title), h('small', null, sub)),
    h('span', { class: 'auto-switch', 'aria-hidden': 'true' }, h('span', { class: 'auto-knob' })));
  };
  const extraRows = h('div', { class: 'auto-rows' },
    optRow('spicy', 'Spicy kort 🌶️', 'Seksuelle spørgsmål og udfordringer – kun for voksne, der er med på den'),
    optRow('offensive', 'Offensive kort 😈', 'Brutale roasts og ærlige spørgsmål om hinanden'));
  const n = eligible(ctx.snap.players).length;
  const on = new Set<GameKind>(enabledGames(st.settings));
  const rows = ALL_KINDS.map((kind) => {
    const short = n < minPlayers(kind);
    const checked = on.has(kind);
    return h('button', {
      class: 'auto-row' + (checked && !short ? ' on' : ''),
      role: 'switch',
      'aria-checked': String(checked),
      disabled: short || !!ctx.busy,
      onclick: (e: Event) => {
        flipSwitch(e.currentTarget as HTMLElement);
        // Computed from the latest settings at write time, so two quick toggles can't overwrite each other.
        ctx.actions.setAutoSettings((cur) => {
          const now = new Set(enabledGames(cur));
          if (now.has(kind)) now.delete(kind); else now.add(kind);
          return { autoGames: ALL_KINDS.filter((k) => now.has(k)) };
        });
      },
    },
    h('span', { class: 'auto-label' }, h('strong', null, gameLabel(kind)), short ? h('small', null, `Kræver mindst ${minPlayers(kind)} spillere`) : null),
    h('span', { class: 'auto-switch', 'aria-hidden': 'true' }, h('span', { class: 'auto-knob' })));
  });
  return h('section', { class: 'auto-panel' },
    h('h3', { class: 'auto-h' }, 'Drikkeniveau'),
    h('p', { class: 'hint', style: 'margin:0 0 8px' }, 'Hvor mange tår der drikkes'),
    levelSeg(ctx, dl),
    h('h3', { class: 'auto-h' }, 'Ekstra kort'),
    extraRows,
    h('h3', { class: 'auto-h' }, 'Automatiske lege'),
    h('p', { class: 'hint', style: 'margin:0 0 8px' }, 'Lege dukker op tilfældigt midt i kortene'),
    segmented(ctx, 'Hvor ofte lege dukker op', gl, GAME_CHANCE, 'autoChance'),
    h('div', { class: 'auto-rows' }, rows),
    h('h3', { class: 'auto-h' }, 'Imposterrunder'),
    segmented(ctx, 'Hvor ofte imposter-runder dukker op', il, IMPOSTER_CHANCE, 'imposterChance'));
}
