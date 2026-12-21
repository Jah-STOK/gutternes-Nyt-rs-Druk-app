/**
 * Turns snapshot transitions into sound cues. `detectCues` is pure (prev + next snapshot + my id -> cues);
 * `observeSnapshot` keeps the previous snapshot so every cue fires once per transition: never on the first
 * snapshot, never on identical re-renders, and never for changes that happened while the page was hidden.
 */
import { serverNow, type RoomSnapshot } from '../net/room';
import type { GameState } from '../game/types';
import { dueIn } from '../game/games/drikhvis';
import { playCue, unlockSfx, type Cue } from './sfx';
import { initMusic, musicGesture, syncMusic } from './music';

export interface CueEvent { cue: Cue; delay: number }
const ev = (cue: Cue, delay = 0): CueEvent => ({ cue, delay });

/** Is the current game step addressed to me (spotlight)? */
function myTurnIn(s: GameState, me: string): boolean {
  if (s.phase === 'card' && s.current) {
    const c = s.current;
    return c.spiller?.playerId === me || c.giv?.playerId === me || c.targets.includes(me);
  }
  const g = s.phase === 'game' ? s.game : undefined;
  if (!g) return false;
  switch (g.kind) {
    case 'sandhed': case 'rodsort': return g.playerId === me;
    case 'vandfald': return g.starterId === me;
    case 'tosandheder': return g.stage === 'tell' && g.order[g.idx] === me;
    default: return false;
  }
}

function gameCues(a: GameState, b: GameState, me: string, out: CueEvent[]): void {
  const g = b.game;
  if (b.phase !== 'game' || !g) return;
  const pg = a.phase === 'game' && a.game?.kind === g.kind ? a.game : undefined;
  if (!pg) {
    out.push(ev('newCard'));
    if (myTurnIn(b, me)) out.push(ev('myTurn', 0.2));
    return;
  }
  switch (g.kind) {
    case 'kongen':
      if (pg.kind === 'kongen' && g.drawn.length > pg.drawn.length) out.push(ev('newCard'));
      break;
    case 'rodsort':
      if (pg.kind !== 'rodsort') break;
      if (g.correct !== undefined && pg.correct === undefined) {
        if (g.playerId === me) out.push(ev(g.correct ? 'win' : 'fail'));
        else out.push(ev('reveal'));
      } else if (g.current !== pg.current && g.current) out.push(ev('newCard'));
      break;
    case 'quiz':
      if (pg.kind !== 'quiz') break;
      if (g.reveal && !pg.reveal) out.push(ev('reveal'));
      else if (g.qIndex !== pg.qIndex) out.push(ev('newCard'));
      break;
    case 'tosandheder':
      if (pg.kind !== 'tosandheder') break;
      if (g.stage === 'reveal' && pg.stage !== 'reveal') out.push(ev('reveal'));
      else if (g.idx !== pg.idx) out.push(ev('newCard'));
      break;
    case 'forsaet':
      if (pg.kind !== 'forsaet') break;
      if (g.stage === 'svar' && pg.stage !== 'svar') out.push(ev('reveal'));
      else if (g.index !== pg.index || (g.stage === 'gaet' && pg.stage === 'skriv')) out.push(ev('newCard'));
      break;
    case 'sandhed':
      if (pg.kind === 'sandhed' && g.text && !pg.text) out.push(ev('reveal'));
      break;
    case 'flipcup':
      if (pg.kind === 'flipcup' && g.stage === 'done' && pg.stage !== 'done') {
        const mine = g.teamA.includes(me) ? 'A' : g.teamB.includes(me) ? 'B' : null;
        out.push(ev(!mine ? 'reveal' : mine === g.winner ? 'win' : 'fail'));
      }
      break;
    default:
  }
  // spotlight: it just became my turn
  if (myTurnIn(b, me) && !myTurnIn(a, me)) out.push(ev('myTurn', 0.2));
}

/** Which cues belong to the move from `prev` to `next`? Empty on first snapshot / no change. */
export function detectCues(prev: RoomSnapshot | null, next: RoomSnapshot, me: string): CueEvent[] {
  if (!prev) return [];
  const a = prev.room.state;
  const b = next.room.state;
  const out: CueEvent[] = [];
  if (b.phase === 'ended') return out;

  if (b.phase === 'lobby' && a.phase === 'lobby') {
    const before = new Set(prev.players.map((p) => p.id));
    if (next.players.some((p) => p.id !== me && !before.has(p.id))) out.push(ev('join'));
  }

  const myReady = (s: RoomSnapshot): boolean => (s.ready ?? []).some((r) => r.player_id === me && r.round === s.room.state.round);
  if (a.round === b.round && myReady(next) && !myReady(prev)) out.push(ev('ready'));

  if (b.phase === 'card' && b.current) {
    const isNew = a.phase !== 'card' || a.current?.card.id !== b.current.card.id;
    if (isNew) {
      out.push(ev('newCard'));
      if (myTurnIn(b, me)) out.push(ev('myTurn', 0.2));
    } else if (b.current.answers && !a.current?.answers) {
      out.push(ev('reveal')); // hvemvar answers locked
    }
  } else if (b.phase === 'result' && a.phase !== 'result') {
    out.push(ev('reveal'));
    if (b.result?.loserIds.includes(me)) out.push(ev('fail', 1.0));
  } else if (b.phase === 'imposter') {
    if (a.phase !== 'imposter') out.push(ev('newCard')); // never a "my turn" chime: it would reveal the imposter
    else if (b.imposter?.revealed && !a.imposter?.revealed) out.push(ev('reveal'));
  } else if (b.phase === 'game') {
    gameCues(a, b, me, out);
  }
  return out;
}

/* ---------------- stateful part ---------------- */

let prev: RoomSnapshot | null = null;
let quietUntil = 0; // snapshots right after coming back to the page only refresh the baseline
const QUIET_MS = 1500;
let tickTimers: ReturnType<typeof setTimeout>[] = [];
let tickKey = '';

function clearTicks(): void {
  for (const t of tickTimers) clearTimeout(t);
  tickTimers = [];
  tickKey = '';
}

/** "Drik hvis…": tick on each of the last 3 seconds of a statement. */
function scheduleTicks(s: GameState): void {
  const g = s.phase === 'game' ? s.game : undefined;
  const key = g?.kind === 'drikhvis' && g.stage === 'play' && !g.paused ? `${s.round}:${g.idx}:${g.startedAt}` : '';
  if (key === tickKey) return;
  clearTicks();
  tickKey = key;
  if (!key || g?.kind !== 'drikhvis') return;
  const due = dueIn(g, serverNow());
  for (const left of [3, 2, 1]) {
    const wait = due - left * 1000;
    if (wait > 0) tickTimers.push(setTimeout(() => { if (document.visibilityState === 'visible') playCue('tick'); }, wait));
  }
}

/** Call with every rendered snapshot (cheap; identical snapshots produce nothing). */
export function observeSnapshot(next: RoomSnapshot, me: string): void {
  try {
    const was = prev;
    prev = next;
    if (Date.now() >= quietUntil) {
      for (const c of detectCues(was, next, me)) playCue(c.cue, c.delay);
    }
    const st = next.room.state;
    syncMusic({ phase: st.phase, host: next.room.host_id === me });
    scheduleTicks(st);
  } catch { /* sound must never break rendering */ }
}

/** Left the room / back at the start screen. */
export function resetSound(): void {
  prev = null;
  quietUntil = 0;
  clearTicks();
  try { syncMusic(null); } catch { /* ignore */ }
}

/** "Spillet er slut". */
export function soundEnded(): void {
  clearTicks();
  prev = null;
  try { syncMusic(null); playCue('ended'); } catch { /* ignore */ }
}

/** Once at startup: unlock audio on the first gesture and handle page visibility. */
export function initSound(): void {
  initMusic();
  const unlock = (): void => { unlockSfx(); musicGesture(); };
  document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  document.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') clearTicks();
    else { quietUntil = Date.now() + QUIET_MS; tickKey = ''; if (prev) scheduleTicks(prev.room.state); }
  });
}
