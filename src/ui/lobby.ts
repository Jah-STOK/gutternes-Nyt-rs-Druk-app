import { eligible } from '../game/presence';
import { h } from './render';
import { playerChip, popDelays } from './chips';
import { icon } from './icons';
import { logo } from './logo';
import type { RoomCtx } from './types';
import { hostBtn, waitingFor } from './game';
import { canStart, isHost } from './viewModel';
import { autoSettingsPanel } from './games/autosettings';
import { MAX_PLAYERS } from '../net/room';
import { qrCard, shareButton } from './qr';

/** Survives the lobby re-render on every snapshot. Small screens start collapsed so the start button stays reachable. */
let qrOpen = typeof window !== 'undefined' ? window.innerHeight >= 760 : false;

function joinBox(code: string): HTMLElement {
  const label = h('p', { class: 'hint center label' });
  const qr = h('div', { id: 'lobby-qr' }, qrCard(code));
  const toggle = h('button', { class: 'ghost qr-toggle', type: 'button', 'aria-controls': 'lobby-qr' });
  const box = h('div', { class: 'join-box' }, label, qr, h('div', { class: 'code' }, code),
    h('div', { class: 'join-actions' }, toggle, shareButton(code)));
  const sync = () => {
    qr.hidden = !qrOpen;
    box.classList.toggle('open', qrOpen);
    label.textContent = qrOpen ? 'Scan for at deltage' : 'Rumkode – giv den til vennerne';
    toggle.setAttribute('aria-expanded', String(qrOpen));
    toggle.replaceChildren(qrOpen ? 'Skjul QR-kode' : 'Vis QR-kode');
  };
  toggle.addEventListener('click', () => { qrOpen = !qrOpen; sync(); });
  sync();
  return box;
}

export function playerGrid(ctx: RoomCtx): HTMLElement {
  const { players, room } = ctx.snap;
  const delays = popDelays(`lobby:${ctx.code}`, players.map((p) => p.id));
  return h(
    'div',
    { class: 'grid' },
    players.map((p, i) =>
      playerChip(p, { me: p.id === ctx.me, host: p.id === room.host_id, pop: delays[i] }),
    ),
  );
}

export function lobbyScreen(ctx: RoomCtx): HTMLElement {
  const n = eligible(ctx.snap.players).length;
  const total = ctx.snap.players.length;
  const host = isHost(ctx.snap, ctx.me);
  return h(
    'section',
    { class: 'lobby' },
    h('div', { class: 'lobby-logo' }, logo({ size: 'sm' })),
    joinBox(ctx.code),
    h('p', { class: 'hint count' }, icon('users', 20), `${total}/${MAX_PLAYERS} spillere`),
    playerGrid(ctx),
    autoSettingsPanel(ctx),
    host
      ? h('div', { class: 'host-bar' },
          !canStart(n) ? h('p', { class: 'hint center' }, 'Der skal mindst være 2 spillere') : null,
          hostBtn(ctx, 'Start', () => ctx.actions.start(), 'big', !canStart(n), 'play'))
      : waitingFor(ctx, 'Venter på at værten starter…'),
  );
}
