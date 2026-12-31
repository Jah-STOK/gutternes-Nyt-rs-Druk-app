import { resetAnimationSync, syncAnimations } from './ui/animSync';
import { replaceKeepingFocus } from './ui/keepFocus';
import './fonts.css';
import './styles.css';
import { APP_VERSION, APP_DOWNLOAD_URL } from './config';
import { initNative, isNativeApp, nativePlatform } from './native';
import { clearLastRoom, getNativeRoom, getPlayerId, setLastRoom, takeClosedRoom } from './net/identity';
import { claimHost, getLastRoom, joinRoom, markClosing, prunePlayers, refreshRoom, serverNow, setStateIf, subscribe, touchPlayer } from './net/room';
import { GRACE_MS, PRUNE_EVERY_MS, TOUCH_MS, claimCandidate, settlePresence, takeoverStep, type SettleState } from './game/presence';
import type { RoomSnapshot } from './net/room';
import { isVoteCard, type GameState } from './game/types';
import { loadCustomCards } from './net/cards';
import { dueIn } from './game/games/drikhvis';
import { clearOptimisticSettings, withOptimisticSettings, autoReveal, givResolveState, autoStep, drikhvisNextState, flipcupResolveState, makeActions, resultState, rodsortResolveState, sandhedResolveState } from './ui/actions';
import { initMidnight } from './ui/midnight';
import { createWakeLock } from './ui/wakeLock';
import { initHaptics } from './ui/haptics';
import { initSound, observeSnapshot, resetSound, soundEnded } from './ui/soundCues';
import { errorMessage, h } from './ui/render';
import { roomScreen } from './ui/room';
import { ourCardsScreen } from './ui/ourCards';
import { NAME_KEY, startScreen } from './ui/start';
import { currentVotes, hostGone, isHost, voteProgress } from './ui/viewModel';
import { endedScreen } from './ui/ended';
import { readyProgress } from './game/advance';
import { createPressGate } from './ui/press';
import { hideWord, onWordReleased, wordHeld } from './ui/game';

const app = document.querySelector<HTMLDivElement>('#app')!;

let code = '';
let snap: RoomSnapshot | null = null;
let unsub: (() => void) | null = null;
let seenMe = false;
let lastJson = '';
let lastRaw: RoomSnapshot | null = null;
let autoShown = '';
/** Room/round/phase `autoShown` belongs to. */
let autoAt = '';
/** Since when the host has been gone (automatic takeover). */
let hostLostSince: number | null = null;
let busy = false;
let connectTimer: ReturnType<typeof setTimeout> | undefined;
const wakeLock = createWakeLock(() => (navigator as { wakeLock?: { request(t: 'screen'): Promise<unknown> } }).wakeLock);
let cardsOpen = false;

function stop(): void {
  resetAnimationSync();
  clearOptimisticSettings();
  clearTimeout(connectTimer);
  wakeLock.off();
  unsub?.();
  unsub = null;
  snap = null;
  seenMe = false;
  lastJson = '';
  lastRaw = null;
  autoShown = '';
  autoAt = '';
  hostLostSince = null;
  resetSound();
  clearTimeout(dhTimer);
  dhKey = '';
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
  // `round` is the one the tap was made in: the game may have moved on before the reply came back.
  (target, round) => {
    if (!snap) return;
    const me = getPlayerId();
    const votes = snap.votes.filter((v) => !(v.voter_id === me && v.round === round));
    if (target !== null) votes.push({ voter_id: me, target_id: target, round });
    snap = { ...snap, votes };
    render();
  },
  () => showStart(),
  (b) => {
    busy = b;
    render();
  },
  () => openCards(render),
  (on, round) => {
    if (!snap) return;
    const me = getPlayerId();
    const ready = (snap.ready ?? []).filter((r) => !(r.player_id === me && r.round === round));
    if (on) ready.push({ player_id: me, round });
    snap = { ...snap, ready };
    render();
  },
  (c) => { if (code === c && unsub) showEnded(); },
  (value, round) => {
    if (!snap) return;
    const me = getPlayerId();
    const answers = snap.answers.filter((a) => !(a.player_id === me && a.round === round));
    if (value !== null) answers.push({ player_id: me, round, value });
    snap = { ...snap, answers };
    render();
  },
);

/** Game over: forget the room (code + closed marker) and show the end screen. Name and deck password stay on the device. */
function showEnded(): void {
  stop();
  cardsOpen = false;
  clearLastRoom();
  takeClosedRoom();
  soundEnded();
  app.replaceChildren(endedScreen(() => showStart()));
}

function updateBanner(): HTMLElement {
  // The phone app carries its own copy of the game, so a reload doesn't help: point Android testers to the new build.
  if (isNativeApp()) {
    return nativePlatform() === 'android'
      ? h('button', { class: 'update-banner', onclick: () => { location.href = APP_DOWNLOAD_URL; } }, 'Ny udgave – hent den nye app')
      : h('div', { class: 'update-banner' }, 'Ny udgave – opdater appen i TestFlight');
  }
  return h('button', { class: 'update-banner', onclick: () => location.reload() }, 'Ny udgave – genindlæs');
}

/** Game state and round on the screen right now, and whether a redraw is waiting for a finger to be lifted. */
let shownState = '';
let shownRound = '';
let waiting = false;
const press = createPressGate(window, () => { if (waiting) render(); });
onWordReleased(() => { if (waiting) render(); });

function render(): void {
  waiting = false;
  if (!snap || cardsOpen) return;
  const state = code + JSON.stringify(snap.room.state);
  // Only other players' taps can wait. When the game itself moved on, a finger on the old button must not count in the new round.
  if ((press.held() || wordHeld()) && state === shownState) { waiting = true; return; }
  hideWord();
  shownState = state;
  observeSnapshot(snap, getPlayerId());
  const round = `${code}:${snap.room.state.round}:${snap.room.state.phase}`;
  const typing = document.activeElement?.matches('input, textarea') ?? false;
  const y = round === shownRound || typing ? window.scrollY : 0; // a new card starts at the top
  shownRound = round;
  const sheetY = app.querySelector('.sheet')?.scrollTop ?? 0;
  try {
    const screen = roomScreen({ code, me: getPlayerId(), snap: withOptimisticSettings(snap), actions, busy });
    const newer = (snap.room.state.v ?? 0) > APP_VERSION;
    const nodes = newer ? [updateBanner(), screen] : [screen];
    if (!replaceKeepingFocus(app, nodes)) app.replaceChildren(...nodes);
    syncAnimations(app);
  } catch (e) {
    console.error('render failed', e);
    app.replaceChildren(
      h('main', { class: 'screen' }, h('button', { class: 'ghost', onclick: () => location.reload() }, 'Noget gik galt – tryk for at genindlæse')),
    );
  }
  window.scrollTo(0, y);
  if (sheetY) app.querySelector('.sheet')?.scrollTo(0, sheetY);
}

/**
 * Auto-writes must not resurrect a state the host has already left: skip while a host button write is
 * in flight, and let the database compare round+phase (compare-and-set) as part of the write itself.
 */
function guardedWrite(s: RoomSnapshot, next: GameState, key: string, guard: { noGivSplit?: boolean } = {}): void {
  const c = code;
  // Clearing lastJson lets the next poll (same JSON) retry the auto-write.
  const reset = () => { if (autoShown === key) { autoShown = ''; lastJson = ''; } };
  if (busy) { reset(); return; }
  const was = s.room.state;
  void (async () => {
    try {
      // One request: the database itself compares round + phase (+ giv split) and only then writes.
      const ok = await setStateIf(c, next, { round: was.round, phase: was.phase, seq: was.seq, ...guard });
      if (!ok) { reset(); refreshRoom(); } // the game had moved on: fetch it now instead of at the next poll
    } catch {
      reset();
    }
  })();
}

/** Host auto-reveals the result once everyone has voted. */
function autoResult(s: RoomSnapshot): void {
  const st = s.room.state;
  if (!isHost(s, getPlayerId())) return;
  const votable =
    (st.phase === 'card' && isVoteCard(st.current?.card.type)) || (st.phase === 'imposter' && st.imposter?.voting);
  if (!votable || !voteProgress(s).all || currentVotes(s).length === 0) return;
  const key = `${code}:${st.round}`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, resultState(s), key);
}

/** Host moves on by itself once every eligible player has tapped "Klar ✓" (same state as the old host button). */
function autoAdvance(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const st = s.room.state;
  const step = autoStep(s, readyProgress(s.players, s.ready ?? [], st.round));
  if (!step) return;
  const key = `${code}:${step.key}:ready`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, step.next(), key);
}

/** Host reveals by itself once every eligible player has answered/voted (hvemvar, quiz, to sandheder, forsæt). */
function autoRevealStep(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const step = autoReveal(s);
  if (!step) return;
  const key = `${code}:${step.key}:reveal`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, step.next(), key);
}

/** Host locks the "Del ud" split once the chosen player has sent a valid one (a random split that got there first wins). */
function autoGiv(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = givResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:giv`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, next, key, { noGivSplit: true });
}

/** Host fills in the sandhed/konsekvens text once, as soon as the chosen player has answered. */
function autoSandhed(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = sandhedResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:sandhed`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, next, key);
}

/** Host draws the rød/sort card once, as soon as the chosen player has guessed. */
function autoRodSort(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = rodsortResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:rodsort`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, next, key);
}

/** Host marks Flip the cup done as soon as a team has landed every slot. */
function autoFlipcup(s: RoomSnapshot): void {
  if (!isHost(s, getPlayerId())) return;
  const next = flipcupResolveState(s);
  if (!next) return;
  const key = `${code}:${s.room.state.round}:flipcup`;
  if (autoShown === key) return;
  autoShown = key;
  guardedWrite(s, next, key);
}

let dhTimer: ReturnType<typeof setTimeout> | undefined;
let dhKey = '';

/**
 * Host drives "Drik hvis…": one timer per statement (keyed on room+round; every host write bumps the round),
 * firing once the statement has been up STEP_MS. The write goes through guardedWrite, so a button press that
 * got there first wins; if the write is skipped or fails we retry shortly.
 */
function autoDrikhvis(s: RoomSnapshot): void {
  const st = s.room.state;
  const g = st.game;
  const active = isHost(s, getPlayerId()) && st.phase === 'game' && g?.kind === 'drikhvis' && g.stage === 'play' && !g.paused;
  const key = active ? `${code}:${st.round}:drikhvis` : '';
  if (key === dhKey) return;
  clearTimeout(dhTimer);
  dhKey = key;
  if (!active || g?.kind !== 'drikhvis') return;
  const fire = () => {
    const cur = snap;
    const cg = cur?.room.state.game;
    if (!cur || dhKey !== key || cg?.kind !== 'drikhvis') return;
    guardedWrite(cur, drikhvisNextState(cur), key);
    dhTimer = setTimeout(() => { if (snap && dhKey === key) fire(); }, 1500);
  };
  dhTimer = setTimeout(fire, dueIn(g, serverNow()));
}

/** Shown with the code prefilled when my row was pruned (phone slept >10 min) or removed. */
const GONE_MSG = 'Du var væk for længe – tryk Deltag for at komme ind igen';

/** Grace after load/wake and the host-away hold (see settlePresence). */
let presence: SettleState = { graceUntil: Date.now() + GRACE_MS, hostAwaySince: null };
const inGrace = () => Date.now() < presence.graceUntil;

function onSnap(raw: RoomSnapshot): void {
  lastRaw = raw;
  const r = settlePresence(raw.players, !!raw.hostAway, presence, Date.now());
  presence = r.state;
  const s: RoomSnapshot = { ...raw, players: r.players, hostAway: r.hostAway };
  if (s.room.state.phase === 'ended') {
    showEnded();
    return;
  }
  const json = JSON.stringify(s);
  if (json === lastJson) return;
  lastJson = json;
  const me = getPlayerId();
  if (!seenMe) {
    if (!s.players.some((p) => p.id === me)) {
      clearLastRoom();
      showStart(GONE_MSG, code);
      return;
    }
    seenMe = true;
  } else if (!s.players.some((p) => p.id === me)) {
    clearLastRoom();
    showStart(GONE_MSG, code);
    return;
  }
  clearTimeout(connectTimer);
  snap = s;
  // A round/phase that changed (also backwards: new game, overwritten write) must never leave a key stuck.
  const at = `${code}:${s.room.state.round}:${s.room.state.phase}`;
  if (at !== autoAt) {
    autoAt = at;
    autoShown = '';
  }
  render();
  // render() never throws, so the host's auto-actions always run
  autoResult(s);
  autoAdvance(s);
  autoRevealStep(s);
  autoSandhed(s);
  autoGiv(s);
  autoRodSort(s);
  autoFlipcup(s);
  autoDrikhvis(s);
}

function enter(c: string): void {
  stop();
  code = c;
  presence = { graceUntil: Date.now() + GRACE_MS, hostAwaySince: null };
  app.replaceChildren(
    h(
      'main',
      { class: 'screen' },
      h('h1', null, 'Forbinder…'),
      h('button', { class: 'ghost', onclick: () => { clearLastRoom(); showStart(); } }, 'Tilbage'),
    ),
  );
  void loadCustomCards();
  void wakeLock.on();
  void touchPlayer();
  unsub = subscribe(c, onSnap, () => { if (code === c && unsub) showEnded(); });
  connectTimer = setTimeout(() => {
    if (snap) return;
    app.querySelector('h1')!.textContent = 'Kan ikke forbinde – tjek nettet eller tryk Tilbage';
  }, 8000);
}

/** `?r=ABCD` from a QR/shared link: validate, then strip it so reloads/sharing don't loop. */
function takeJoinCode(): string | null {
  const raw = new URLSearchParams(location.search).get('r');
  if (raw === null) return null;
  const u = new URL(location.href);
  u.searchParams.delete('r');
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  return /^[A-Za-z]{4}$/.test(raw) ? raw.toUpperCase() : null;
}

/** Start screen with the code prefilled; one tap on Deltag (or the name field if no name is remembered). */
function showJoinLink(c: string): void {
  showStart(undefined, c);
  const hasName = !!localStorage.getItem(NAME_KEY);
  app.querySelector<HTMLElement>(hasName ? 'button.big.ghost' : 'input')?.focus();
}

async function boot(): Promise<void> {
  if (import.meta.env.DEV && location.search.includes('demo')) {
    const { runDemo } = await import('./ui/demo');
    runDemo(app);
    return;
  }
  const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
  // A reload fires pagehide too (room key moved to the closed marker): put the player straight back in.
  const closed = takeClosedRoom();
  const joinCode = takeJoinCode();
  if (joinCode && !(closed === joinCode && nav?.type === 'reload') && getLastRoom() !== joinCode) {
    showJoinLink(joinCode);
    return;
  }
  // App only (null on the web): the room we were in before the WebView was killed.
  const native = getNativeRoom();
  if (closed && nav?.type !== 'reload' && closed !== native) {
    showStart(undefined, closed);
    return;
  }
  const last = getLastRoom();
  const rejoin = closed ?? (last ? null : native);
  if (rejoin) {
    try {
      await joinRoom(rejoin, localStorage.getItem(NAME_KEY) ?? '');
      enter(rejoin);
    } catch (e) {
      if (errorMessage(e) === 'Rummet findes ikke') clearLastRoom();
      showStart(undefined, rejoin);
    }
    return;
  }
  if (last) enter(last);
  else showStart();
}

/** Host gone for a while: the next in line takes over (the database decides who actually wins). */
function autoClaim(): void {
  const s = snap;
  const gone = !!s && !!unsub && visible() && !inGrace() && !isHost(s, getPlayerId()) && hostGone(s);
  const step = takeoverStep(hostLostSince, gone, presence.hostAwaySince, Date.now());
  hostLostSince = step.since;
  if (!s || !step.claim || claimCandidate(s.players, s.room.host_id) !== getPlayerId()) return;
  // Start over, so a failed attempt is only repeated after another full wait.
  hostLostSince = Date.now();
  void claimHost(code, s.room.host_id).catch(() => undefined);
}
setInterval(autoClaim, 1000);

/* Presence: heartbeat while visible; the host prunes players unseen for 10 min. */
const visible = () => document.visibilityState === 'visible';
setInterval(() => { if (unsub && visible()) void touchPlayer(); }, TOUCH_MS);
setInterval(() => { if (snap && visible() && !inGrace() && isHost(snap, getPlayerId())) void prunePlayers(code); }, PRUNE_EVERY_MS);
document.addEventListener('visibilitychange', () => {
  if (!visible()) return;
  presence = { graceUntil: Date.now() + GRACE_MS, hostAwaySince: null };
  if (unsub) void touchPlayer();
  // Re-render at once with the grace applied, so stale "væk" chips don't linger until the refetch.
  if (unsub && lastRaw) { lastJson = ''; onSnap(lastRaw); }
});
// Real close only (not bfcache, not backgrounding): leave the room. iOS may skip this; the prune is the fallback.
window.addEventListener('pagehide', (e) => { if (!e.persisted && unsub && code) markClosing(code); });
// The page survived after all (bfcache / iOS app switch): clear the closing flag and keep the room.
window.addEventListener('pageshow', () => { if (unsub && code) { setLastRoom(code); void touchPlayer(); } });

initMidnight();
initHaptics();
void initNative();
initSound();
void boot();

document.addEventListener('visibilitychange', () => {
  if (visible() && unsub) void wakeLock.on();
});
