import { activeSlot } from '../game/games/flipcup';
import { h } from './render';
import { tick } from './haptics';
import { answersFor, joinNames, namesOf } from './viewModel';
import type { RoomCtx } from './types';

/** Whose turn it is on turn-based screens. `key` changes only when a new turn starts. */
function currentTurn(ctx: RoomCtx): { key: string; ids: string[]; marker: boolean } | null {
  const st = ctx.snap.room.state;
  const turn = (key: string, ids: (string | undefined)[], marker = true) => {
    const known = ids.filter((id): id is string => ctx.snap.players.some((p) => p.id === id));
    return known.length ? { key: `${ctx.code}:${key}:${known.join(',')}`, ids: known, marker } : null;
  };
  if (st.phase === 'card' && st.current) {
    const c = st.current;
    const key = `card:${st.cards ?? st.round}:${c.card.id}`;
    if (c.card.type === 'spiller') return turn(key, [c.spiller?.playerId]);
    if (c.card.type === 'giv') return c.giv?.split ? null : turn(key, [c.giv?.playerId]);
    if (c.card.type === 'udfordring') return turn(key, c.targets);
    return null;
  }
  const g = st.phase === 'game' ? st.game : undefined;
  if (!g) return null;
  switch (g.kind) {
    case 'vandfald': return turn(g.kind, [g.starterId]);
    case 'sandhed': return turn(g.kind, [g.playerId]);
    // Several guesses in a row by the same player are one turn.
    case 'rodsort': return turn(g.kind, [g.playerId]);
    case 'tosandheder': return g.stage === 'tell' ? turn(`${g.kind}:${g.idx}`, [g.order[g.idx]]) : null;
    case 'flipcup': {
      if (g.stage !== 'play') return null;
      const answers = answersFor(ctx.snap, g.round);
      const ids = (['A', 'B'] as const).map((t) => (t === 'A' ? g.teamA : g.teamB)[activeSlot(g, t, answers)]);
      // The cup widget has its own "Din tur!".
      return turn(`${g.kind}:${g.round}`, ids, false);
    }
    default: return null;
  }
}

let lastKey = '';
let lastMine = false;
/** Lives outside #app: a live region that is rebuilt with the screen would never be announced. */
let live: HTMLElement | null = null;
let clearTimer: ReturnType<typeof setTimeout> | undefined;

function announce(text: string): void {
  if (!live) {
    live = h('div', { class: 'sr-only turn-live', 'aria-live': 'polite' });
    document.body.append(live);
  }
  const el = live;
  el.textContent = '';
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => {
    el.textContent = text;
    clearTimer = setTimeout(() => { el.textContent = ''; }, 4000);
  }, 100);
}

/** Announces a new turn (one buzz if it became mine) and returns the gold marker for the player on turn. */
export function turnMarker(ctx: RoomCtx): HTMLElement | null {
  const t = currentTurn(ctx);
  if (!t) {
    lastKey = '';
    lastMine = false;
    return null;
  }
  const mine = t.ids.includes(ctx.me);
  // Flipcup's key lists both active players: the other team moving on is not a new turn for me.
  const newForMe = mine && (!lastMine || (t.key !== lastKey && t.marker));
  if (t.key !== lastKey) {
    if (!mine) announce(`${joinNames(namesOf(ctx.snap, t.ids))} er på`);
    else if (newForMe) announce('Din tur!');
    if (newForMe) tick(40);
  }
  lastKey = t.key;
  lastMine = mine;
  return mine && t.marker ? h('div', { class: 'turn-mark' }, 'DIN TUR!') : null;
}
