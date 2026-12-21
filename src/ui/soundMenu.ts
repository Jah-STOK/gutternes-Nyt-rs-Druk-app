import { h } from './render';
import { icon } from './icons';
import { onSfxChange, playCue, setSfxOn, sfxOn, unlockSfx } from './sfx';
import { getMusicPref, musicWanted, nextMusicPref, setMusicPref, type MusicPref } from './musicPref';
import { musicGesture, refreshMusic } from './music';

const MUSIC_TEXT: Record<MusicPref, string> = { auto: 'Auto · vært', on: 'Til', off: 'Fra' };

/** "Lydeffekter" and "Ventemusik" switches for the room menu (>= 44 px targets, aria-pressed = actually sounding on this phone). */
export function soundToggles(host: boolean): HTMLElement {
  const sfx = h('button', { class: 'ghost snd-toggle', type: 'button' });
  const music = h('button', { class: 'ghost snd-toggle', type: 'button' });
  const paint = (): void => {
    const on = sfxOn();
    sfx.replaceChildren(icon(on ? 'volume' : 'volume-off', 22), h('span', { class: 'snd-label' }, 'Lydeffekter'), h('span', { class: 'snd-state' }, on ? 'Til' : 'Fra'));
    sfx.setAttribute('aria-pressed', String(on));
    const pref = getMusicPref();
    const live = musicWanted(pref, host);
    music.replaceChildren(icon(live ? 'volume' : 'volume-off', 22), h('span', { class: 'snd-label' }, 'Ventemusik'), h('span', { class: 'snd-state' }, MUSIC_TEXT[pref]));
    music.setAttribute('aria-pressed', String(live));
    music.setAttribute('aria-label', `Ventemusik: ${MUSIC_TEXT[pref]}${pref === 'auto' ? (host ? ' (du er vært, så musikken spiller)' : ' (du er ikke vært, så den er slukket)') : ''}`);
  };
  sfx.addEventListener('click', () => {
    unlockSfx();
    setSfxOn(!sfxOn());
    paint();
    if (sfxOn()) playCue('ready');
  });
  music.addEventListener('click', () => {
    unlockSfx();
    musicGesture();
    setMusicPref(nextMusicPref(getMusicPref()));
    paint();
    refreshMusic();
  });
  paint();
  const off = onSfxChange(() => { if (sfx.isConnected) paint(); else off(); });
  return h('div', { class: 'snd-toggles' }, sfx, music);
}
