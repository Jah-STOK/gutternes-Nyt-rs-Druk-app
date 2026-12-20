import './styles.css';
import { clearLastRoom, getPlayerId } from './net/identity';
import { getLastRoom, setState, subscribe } from './net/room';
import type { RoomSnapshot } from './net/room';
import { loadCustomCards } from './net/cards';
import { makeActions, resultState, rodsortResolveState, sandhedResolveState } from './ui/actions';
import { initMidnight } from './ui/midnight';
import { h } from './ui/render';
import { roomScreen } from './ui/room';
import { ourCardsScreen } from './ui/ourCards';
import { startScreen } from './ui/start';
import { currentVotes, isHost, voteProgress } from './ui/viewModel';

const app = document.querySelector<HTMLDivElement>('#app')!;

let code = '';
let snap: RoomSnapshot | null = null;
let unsub: (() => void) | null = null;
let seenMe = false;
let lastJson = '';
let autoShown = '';
let busy = false;
let connectTimer: ReturnType<typeof setTimeout> | undefined;
let wakeLock: { release?: () => Promise<void> } | null = null;
let cardsOpen = false;

function stop(): void {
  clearTimeout(connectTimer);
  void wakeLock?.release?.().catch(() => undefined);
  wakeLock = null;
  unsub?.();
  unsub = null;
  snap = null;
  seenMe = false;
  lastJson = '';
}

function showStart(message?: string, prefill?: string): void {
  stop();
  cardsOpen = false;
  app.replaceChildren(startScreen({ code: prefill, message, onEnter: enter, onOurCards: () => openCards(() => showStart(undefined, prefill)) }));
}

/** "Vores kort" screen; snapshots keep arriving in the background but never replace it. */
function openCards(back: () => void): void {
  cardsOpen = true;
  app.replaceChildren(ourCardsScreen({ onBack: () => { cardsOpen = false; back(); } }));
}

const actions = makeActions(
  () => code,
  () => snap,
  (target) => {
    if (!snap) return;
    const me = getPlayerId();
    const round = snap.room.state.round;
    const votes = snap.votes.filter((v) => !(v.voter_id === me && v.round === round));
    votes.push({ voter_id: me, target_id: target, round });
    snap = { ...snap, votes };
    render();
  },
  () => showStart(),
  (b) => {
    busy = b;
    render();
  },
  () => openCards(render),
);

function render(): void {
  if (!snap || cardsOpen) return;
  const y = window.scrollY;
  app.replaceChildren(roomScreen({ code, me: getPlayerId(), snap, actions, busy }));
  window.scrollTo(0, y);
}

/** Host auto-reveals the result once everyone has voted. */
function autoResult(s: RoomSnapshot): void {
  const st = s.room.state;
  if (!isHost(s, getPlayerId())) return;
  const votable =
    (st.phase === 'card' && st.current?.card.type === 'mest') || (st.phase === 'imposter' && st.imposter?.voting);
  if (!votable || !voteProgress(s).all || currentVotes(s).length === 0) return;
  const key = `${code}:${st.round}`;
  if (autoShown === key) return;
  autoShown = key;
  setState(code, resultState(s)).catch(() => (autoShown = ''));
}

/** Host fills in the sandhed/konsekvens text once, as soon as the chosen player has answered. */
function autoSandhed(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = sandhedResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:sandhed`;
  if (autoShown === key) return;
  autoShown = key;
  setState(code, next).catch(() => (autoShown = ''));
}

/** Host draws the rød/sort card once, as soon as the chosen player has guessed. */
function autoRodSort(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = rodsortResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:rodsort`;
  if (autoShown === key) return;
  autoShown = key;
  setState(code, next).catch(() => (autoShown = ''));
}

function onSnap(s: RoomSnapshot): void {
  const json = JSON.stringify(s);
  if (json === lastJson) return;
  lastJson = json;
  const me = getPlayerId();
  if (!seenMe) {
    if (!s.players.some((p) => p.id === me)) {
      clearLastRoom();
      showStart('Du er ikke længere med i rummet – skriv navn og tryk Deltag', code);
      return;
    }
    seenMe = true;
  } else if (!s.players.some((p) => p.id === me)) {
    clearLastRoom();
    showStart('Du er ikke længere med i rummet', code);
    return;
  }
  clearTimeout(connectTimer);
  snap = s;
  render();
  autoResult(s);
  autoSandhed(s);
  autoRodSort(s);
}

function enter(c: string): void {
  stop();
  code = c;
  app.replaceChildren(
    h(
      'main',
      { class: 'screen' },
      h('h1', null, 'Forbinder…'),
      h('button', { class: 'ghost', onclick: () => { clearLastRoom(); showStart(); } }, 'Tilbage'),
    ),
  );
  void loadCustomCards();
  void requestWakeLock();
  unsub = subscribe(c, onSnap);
  connectTimer = setTimeout(() => {
    if (snap) return;
    app.querySelector('h1')!.textContent = 'Kan ikke forbinde – tjek nettet eller tryk Tilbage';
  }, 8000);
}

async function boot(): Promise<void> {
  if (import.meta.env.DEV && location.search.includes('demo')) {
    const { runDemo } = await import('./ui/demo');
    runDemo(app);
    return;
  }
  const last = getLastRoom();
  if (last) enter(last);
  else showStart();
}

initMidnight();
void boot();

/** Keep the screen on while playing; silently ignored where unsupported. */
type WakeLockNav = Navigator & { wakeLock?: { request(t: 'screen'): Promise<unknown> } };
async function requestWakeLock(): Promise<void> {
  try {
    wakeLock = ((await (navigator as WakeLockNav).wakeLock?.request('screen')) as typeof wakeLock) ?? null;
  } catch {
    /* not allowed / unsupported */
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && unsub) void requestWakeLock();
});
