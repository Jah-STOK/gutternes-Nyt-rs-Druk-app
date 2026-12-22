import './flipcup.css';
import { nativeTap } from '../../native';
import { h } from '../render';
import { icon } from '../icons';
import { playerChip } from '../chips';
import { confettiBurst } from '../confetti';
import { hostBtn } from '../game';
import { answersFor } from '../viewModel';
import {
  TEAM_NAME, activeSlot, judge, landedCount, loserOf, pendulum, powerFromVelocity, randomZone, teamProgress,
  type Team, type Zone,
} from '../../game/games/flipcup';
import type { RoomCtx } from '../types';
import type { FlipcupRound } from '../../game/games/types';
import type { Player } from '../../game/types';
import { tx } from '../level';
import { clatter, clonk, onSfxChange, setSfxOn, sfxOn, unlockSfx, whoosh } from '../sfx';

const NS = 'http://www.w3.org/2000/svg';
let lastDone = '';
/** Landings written this session, so the screen moves on before the realtime echo arrives. */
const localLand = new Map<string, number>();
let cache: { key: string; el: HTMLElement } | null = null;
let fcRoom = '';
/** One window blur handler for the current cup widget (replaced, not stacked, when the widget is rebuilt). */
let onBlur: (() => void) | null = null;
let curCtx: RoomCtx | null = null;

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const members = (g: FlipcupRound, t: Team) => (t === 'A' ? g.teamA : g.teamB);

function cupSvg(): SVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 120');
  svg.setAttribute('class', 'fc-cup-svg');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag: string, attrs: Record<string, string>) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.append(e);
  };
  add('path', { d: 'M12 8 H88 L78 112 Q77 118 70 118 H30 Q23 118 22 112 Z', fill: '#e11d48', stroke: '#120a2e', 'stroke-width': '3', 'stroke-linejoin': 'round' });
  add('path', { d: 'M15 40 H85 L83 62 H17 Z', fill: '#fff', opacity: '0.92' });
  add('path', { d: 'M12 8 H88 L87 18 H13 Z', fill: '#be123c' });
  add('ellipse', { cx: '50', cy: '8', rx: '38', ry: '6', fill: '#7f1d1d' });
  add('path', { d: 'M24 24 L28 108', stroke: 'rgba(255,255,255,.35)', 'stroke-width': '5', 'stroke-linecap': 'round', fill: 'none' });
  return svg;
}

const SIP = 'Kun en lille tår i koppen – det er et kapløb, ikke en drukkonkurrence.';
const HINT = 'Swipe koppen opad – eller hold knappen';

/** The active flipper's widget. Cached across re-renders so snapshots don't wipe a flick in progress. */
function cupWidget(round: number, myId: string, base: number): HTMLElement {
  let drank = false;
  let zone: Zone = randomZone();
  let busy = false;
  const root = h('div', { class: 'fc-play' });
  const status = h('p', { class: 'fc-status', 'aria-live': 'polite' }, HINT);
  const band = h('div', { class: 'fc-band' });
  const mark = h('div', { class: 'fc-mark' });
  const gauge = h('div', { class: 'fc-gauge', 'aria-hidden': 'true' }, band, mark);
  const cup = h('div', { class: 'fc-cup' }, h('div', { class: 'fc-face' }, cupSvg()), h('div', { class: 'fc-disc fc-disc--mouth' }), h('div', { class: 'fc-disc fc-disc--base' }));
  const shadow = h('div', { class: 'fc-shadow', 'aria-hidden': 'true' });
  const pop = h('div', { class: 'fc-pop', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'fc-stage' }, pop, shadow, cup, h('div', { class: 'fc-table' }));
  /** Gauge marker by transform (compositor only – no layout every frame while the power pendulum runs). Inner gauge height = 250 − 2×3 px border. */
  const setMark = (p: number) => { mark.style.transform = `translateY(${-Math.max(0, Math.min(1, p)) * 244}px)`; };
  const setZone = () => {
    band.style.bottom = `${(zone.centre - zone.width / 2) * 100}%`;
    band.style.height = `${zone.width * 100}%`;
  };
  setZone();

  /** Frame: [ms, x, y, rotZ, rotX, scaleX, scaleY, easing to next frame]. Same function list everywhere so frames interpolate. */
  type Fr = [number, number, number, number, number, number, number, string];
  const UP = 'cubic-bezier(.2,.65,.4,1)';
  const DOWN = 'cubic-bezier(.55,0,.9,.55)';
  const SMOOTH = 'ease-in-out';
  const tf = (f: Fr) => `translate(${f[1]}px,${f[2]}px) rotateZ(${f[3]}deg) scale(${f[5]},${f[6]}) rotateX(${f[4]}deg)`;
  const track = (el: HTMLElement, frames: Fr[], total: number) =>
    el.animate(frames.map((f) => ({ transform: tf(f), offset: f[0] / total, easing: f[7] })), { duration: total, fill: 'forwards' });
  const PLAN: Record<'land' | 'hard' | 'soft', { total: number; frames: Fr[]; shadow: [number, number, number, number][] }> = {
    // mouth-down landing, squash-and-stretch, two tiny hops
    land: {
      total: 1000,
      frames: [
        [0, 0, 0, 0, 0, 1, 1, UP], [380, 0, -175, 0, -270, 0.97, 1.04, DOWN], [680, 0, 0, 0, -540, 1.0, 1.0, 'linear'],
        [720, 0, 8, 0, -540, 1.1, 0.88, 'ease-out'], [790, 0, -16, 0, -540, 0.97, 1.05, DOWN], [850, 0, 3, 0, -540, 1.04, 0.95, 'ease-out'],
        [910, 0, -5, 0, -540, 0.99, 1.01, DOWN], [960, 0, 0, 0, -540, 1, 1, SMOOTH], [1000, 0, 0, 0, -540, 1, 1, 'linear'],
      ],
      shadow: [[0, 0, 1, 0.8], [380, 0, 0.45, 0.3], [680, 0, 1.05, 0.85], [790, 0, 0.85, 0.6], [850, 0, 1, 0.85], [1000, 0, 1, 0.85]],
    },
    // over-rotates, lands on the rim, bounces and tips off to the right
    hard: {
      total: 1000,
      frames: [
        [0, 0, 0, 0, 0, 1, 1, UP], [340, 6, -195, 0, -330, 0.97, 1.04, DOWN], [580, 22, 16, 4, -402, 1.04, 0.95, 'ease-out'],
        [660, 32, -40, 14, -418, 1, 1, DOWN], [730, 48, 8, 38, -392, 1.05, 0.94, 'ease-out'], [800, 62, -12, 62, -372, 1, 1, DOWN],
        [870, 76, 12, 88, -360, 1.03, 0.97, 'ease-out'], [930, 84, 12, 96, -360, 1, 1, SMOOTH], [1000, 92, 12, 90, -360, 1, 1, 'linear'],
      ],
      shadow: [[0, 0, 1, 0.8], [340, 6, 0.4, 0.3], [580, 22, 1, 0.85], [660, 32, 0.7, 0.5], [800, 62, 0.9, 0.7], [1000, 92, 1.1, 0.8]],
    },
    // half flip, drops on its side, wobbles and rolls a little
    soft: {
      total: 1000,
      frames: [
        [0, 0, 0, 0, 0, 1, 1, UP], [300, -10, -80, -20, -140, 0.97, 1.03, DOWN], [520, -24, 12, -78, -180, 1.06, 0.95, 'ease-out'],
        [620, -28, 2, -92, -180, 1, 1, SMOOTH], [720, -31, 12, -83, -180, 1, 1, SMOOTH], [820, -34, 12, -89, -180, 1, 1, SMOOTH],
        [920, -36, 12, -86, -180, 1, 1, SMOOTH], [1000, -37, 12, -87, -180, 1, 1, 'linear'],
      ],
      shadow: [[0, 0, 1, 0.8], [300, -10, 0.6, 0.4], [520, -24, 1.1, 0.8], [1000, -37, 1.1, 0.8]],
    },
  };

  /** Dust ring + puffs where the cup meets the table (delay is the impact time in ms). */
  const puff = (x: number, delay: number, big: number): void => {
    const ring = h('div', { class: 'fc-puff fc-puff--ring' });
    stage.append(ring);
    ring.style.left = `calc(50% + ${x}px)`;
    ring.animate(
      [{ transform: 'translateX(-50%) scale(.3,.3)', opacity: 0.9 }, { transform: `translateX(-50%) scale(${2.4 * big},${1.4 * big})`, opacity: 0 }],
      { duration: 460, delay, easing: 'ease-out', fill: 'both' });
    for (let i = 0; i < 5; i++) {
      const dot = h('div', { class: 'fc-puff fc-puff--dot' });
      stage.append(dot);
      dot.style.left = `calc(50% + ${x}px)`;
      const dir = i % 2 ? 1 : -1;
      const dx = dir * (22 + i * 9) * big;
      dot.animate(
        [{ transform: 'translate(-50%,0) scale(.5)', opacity: 0.85 }, { transform: `translate(calc(-50% + ${dx}px),${-14 - (i % 3) * 7}px) scale(${1.1 + i * 0.12})`, opacity: 0 }],
        { duration: 520, delay: delay + i * 12, easing: 'ease-out', fill: 'both' });
    }
  };
  const clearPuffs = () => stage.querySelectorAll('.fc-puff').forEach((e) => e.remove());

  const animate = (res: 'land' | 'hard' | 'soft'): Promise<void> => {
    const impact = res === 'land' ? 680 : res === 'hard' ? 580 : 520;
    const plan = PLAN[res];
    if (reduced() || !cup.animate) {
      // no big motion, but the sound and the result text still come
      if (res === 'land') clonk(); else clatter();
      return Promise.resolve();
    }
    root.classList.add('fc-fly');
    whoosh(impact / 1000 * 0.85);
    if (res === 'land') clonk(impact / 1000); else clatter(impact / 1000);
    puff(res === 'land' ? 0 : res === 'hard' ? 22 : -46, impact, res === 'land' ? 1 : 0.8);
    shadow.animate(
      plan.shadow.map(([t, x, sc, o]) => ({ transform: `translateX(calc(-50% + ${x}px)) scale(${sc},${sc})`, opacity: o, offset: t / plan.total })),
      { duration: plan.total, fill: 'forwards' });
    const a = track(cup, plan.frames, plan.total);
    return a.finished.then(() => undefined, () => undefined).then(() => { root.classList.remove('fc-fly'); });
  };

  function reset(): void {
    cup.getAnimations?.().forEach((a) => a.cancel());
    shadow.getAnimations?.().forEach((a) => a.cancel());
    clearPuffs();
    root.classList.remove('fc-fly');
    pop.classList.remove('show', 'bad');
    mark.classList.remove('on');
    zone = randomZone();
    setZone();
    status.textContent = HINT;
    busy = false;
  }

  /** Shared by the flick and the hold button. */
  const attemptFlip = async (power: number): Promise<void> => {
    if (busy) return;
    busy = true;
    const res = judge(power, zone);
    setMark(power);
    mark.classList.add('on');
    await animate(res);
    if (res === 'land') {
      if (!nativeTap('medium')) try { navigator.vibrate?.(30); } catch { /* unsupported */ }
      pop.textContent = 'KLONK!';
      pop.classList.add('show');
      status.textContent = 'Landede! Sender videre…';
      const k = `${round}:${myId}`;
      const n = Math.max(base, localLand.get(k) ?? 0) + 1;
      let ok = false;
      for (let t = 0; t < 3 && !ok; t++) {
        if (t) await new Promise((r) => setTimeout(r, 800));
        ok = (await curCtx?.actions.answer(String(n))) !== false;
      }
      if (ok) {
        localLand.set(k, n);
        // Normally the next snapshot swaps this widget out; if we're still the active flipper (e.g. host
        // changed the slots meanwhile), come back to a usable cup instead of freezing.
        setTimeout(() => { if (cache?.el === root && root.isConnected) reset(); }, 2500);
        return;
      }
      pop.classList.remove('show');
      status.textContent = 'Kunne ikke sende landingen – prøv igen';
      await new Promise((r) => setTimeout(r, 600));
      reset();
      return;
    }
    if (!nativeTap('heavy')) try { navigator.vibrate?.([40, 50, 30, 50, 20]); } catch { /* unsupported */ }
    pop.textContent = res === 'hard' ? 'For hårdt!' : 'For blødt!';
    pop.classList.add('show', 'bad');
    status.textContent = 'Prøv igen';
    await new Promise((r) => setTimeout(r, reduced() ? 400 : 900));
    reset();
  };

  // Flick: pointer samples of the last ~80ms → upward velocity.
  let samples: { t: number; y: number }[] = [];
  cup.addEventListener('pointerdown', (e) => {
    unlockSfx();
    if (busy) return;
    samples = [{ t: performance.now(), y: e.clientY }];
    try { cup.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  });
  cup.addEventListener('pointermove', (e) => {
    if (samples.length) samples.push({ t: performance.now(), y: e.clientY });
  });
  cup.addEventListener('pointerup', (e) => {
    if (!samples.length) return;
    samples.push({ t: performance.now(), y: e.clientY });
    const last = samples[samples.length - 1];
    const first = samples.filter((s) => last.t - s.t <= 80)[0];
    samples = [];
    const v = (first.y - last.y) / Math.max(1, last.t - first.t);
    if (v < 0.12) { status.textContent = 'Swipe hurtigere opad!'; return; }
    void attemptFlip(powerFromVelocity(v));
  });
  cup.addEventListener('pointercancel', () => { samples = []; });

  // Fallback: press-and-hold pendulum.
  let raf = 0;
  let t0 = 0;
  let holdPower = 0;
  const tick = (now: number) => {
    holdPower = pendulum(now - t0);
    setMark(holdPower);
    raf = requestAnimationFrame(tick);
  };
  const hold = h('button', { class: 'big fc-hold', type: 'button' }, icon('bolt', 22), 'Hold for kraft');
  const letGo = () => {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
    // fresh power at the release instant (a quick tap must not reuse the previous attempt's value)
    void attemptFlip(pendulum(performance.now() - t0));
  };
  hold.addEventListener('pointerdown', (e) => {
    unlockSfx();
    if (busy) return;
    e.preventDefault();
    if (raf) { cancelAnimationFrame(raf); raf = 0; } // never two loops
    try { hold.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    t0 = performance.now();
    holdPower = 0;
    mark.classList.add('on');
    raf = requestAnimationFrame(tick);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(ev, letGo);
  if (onBlur) window.removeEventListener('blur', onBlur);
  onBlur = () => { if (root.isConnected || raf) letGo(); };
  window.addEventListener('blur', onBlur);
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  cup.addEventListener('lostpointercapture', () => { samples = []; });

  const scene = h('div', { class: 'fc-scene' }, gauge, stage);
  const sfxBtn = h('button', { class: 'fc-sfx', type: 'button' });
  const paintSfx = () => {
    const on = sfxOn();
    sfxBtn.replaceChildren(icon(on ? 'volume' : 'volume-off', 22));
    sfxBtn.setAttribute('aria-label', on ? 'Lyd til' : 'Lyd fra');
    sfxBtn.setAttribute('aria-pressed', String(on));
  };
  sfxBtn.addEventListener('click', () => { unlockSfx(); setSfxOn(!sfxOn()); paintSfx(); });
  paintSfx();
  const offSfx = onSfxChange(() => { if (sfxBtn.isConnected) paintSfx(); else offSfx(); });
  const show = () => {
    root.replaceChildren(
      sfxBtn,
      drank
        ? h('div', null, scene, status, hold)
        : h('div', { class: 'fc-bund' },
            h('div', { class: 'fc-big' }, 'Din tur!'),
            h('h2', { class: 'fc-title' }, 'Bund din kop!'),
            h('p', { class: 'hint center' }, 'Først skal koppen bundes – så må du flippe.'),
            h('p', { class: 'hint center' }, SIP),
            h('button', { class: 'big fc-bundbtn', type: 'button', onclick: () => { drank = true; show(); } }, icon('glass', 24), 'Jeg har bundet')),
    );
  };
  show();
  return root;
}

function board(ctx: RoomCtx, g: FlipcupRound, answers: { player_id: string; round: number; value: string }[]): HTMLElement {
  const byId = new Map<string, Player>(ctx.snap.players.map((p) => [p.id, p]));
  const col = (t: Team) => {
    const o = members(g, t);
    const prog = teamProgress(g, t, answers);
    const act = activeSlot(g, t, answers);
    const seen = new Map<string, number>();
    const slots = o.map((id, i) => {
      const n = (seen.get(id) ?? 0) + 1;
      seen.set(id, n);
      const p = byId.get(id) ?? { id, name: 'Væk' };
      const twice = o.filter((x) => x === id).length > 1;
      return h('div', { class: 'fc-slot' + (i < prog ? ' done' : '') + (i === act ? ' active' : '') },
        h('span', { class: 'fc-tick', 'aria-hidden': i < prog ? 'true' : null }, i < prog ? '✓' : String(i + 1)),
        i < prog ? h('span', { class: 'sr-only' }, 'færdig: ') : null,
        h('span', { class: 'fc-who' },
          h('span', { class: 'fc-name' + (id === ctx.me ? ' me' : ''), title: p.name }, p.name),
          twice ? h('span', { class: 'fc-x2' }, `${n}/2 flip`) : null));
    });
    return h('div', { class: `fc-col fc-col--${t.toLowerCase()}` },
      h('div', { class: 'fc-colhead' }, h('strong', null, TEAM_NAME[t]), h('span', { class: 'fc-count' }, `${prog}/${o.length}`)),
      slots);
  };
  return h('div', { class: 'fc-board' }, col('A'), col('B'));
}

function doubles(ctx: RoomCtx, g: FlipcupRound): string[] {
  const out: string[] = [];
  for (const o of [g.teamA, g.teamB]) {
    const id = o.find((x) => o.indexOf(x) !== o.lastIndexOf(x));
    const p = id && ctx.snap.players.find((q) => q.id === id);
    if (p) out.push(`${p.name} flipper 2 gange`);
  }
  return out;
}

export function flipcupScreen(ctx: RoomCtx, g: FlipcupRound, host: boolean): HTMLElement[] {
  curCtx = ctx;
  // New room in the same page session: forget the old room's landings and widget.
  if (fcRoom !== ctx.code) { localLand.clear(); cache = null; fcRoom = ctx.code; }
  const byId = new Map(ctx.snap.players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Væk';
  const head = h('div', { class: 'card-type' }, icon('cup', 22), 'Flip the cup');
  const raw = answersFor(ctx.snap, g.round);
  // Overlay my own just-written landings so the relay moves on immediately.
  const mineLocal = localLand.get(`${g.round}:${ctx.me}`) ?? 0;
  const answers = mineLocal > landedCount(raw, ctx.me, g.round)
    ? [...raw.filter((a) => a.player_id !== ctx.me), { player_id: ctx.me, round: g.round, value: String(mineLocal) }]
    : raw;

  if (g.stage === 'done' && g.winner) {
    cache = null;
    const w = g.winner;
    const l = loserOf(w);
    const key = `${g.round}:${w}`;
    if (key !== lastDone) setTimeout(() => confettiBurst({ count: 140 }), 0);
    lastDone = key;
    const mine = members(g, w).includes(ctx.me);
    const losers = [...new Set(members(g, l))].map((id) => byId.get(id)).filter((p): p is Player => !!p);
    return [
      h('div', { class: `card card--flipcup fc-win fc-win--${w.toLowerCase()}` }, head,
        h('div', { class: 'card-text' }, `${TEAM_NAME[w]} vinder!`),
        h('p', { class: 'quip' }, mine ? 'Jeres kop står stolt – skål!' : 'Flot kæmpet – næste gang!')),
      h('div', { class: 'verdict' }, tx(ctx, `${TEAM_NAME[l]} taber – drik 3 tår hver`)),
      h('div', { class: 'losers' }, losers.map((p) => playerChip(p, { me: p.id === ctx.me }))),
      ...(host ? [hostBtn(ctx, 'Omkamp', () => ctx.actions.flipcupRematch(), 'ghost', false, 'rotate-cw')] : []),
    ];
  }

  const myTeam: Team | null = g.teamA.includes(ctx.me) ? 'A' : g.teamB.includes(ctx.me) ? 'B' : null;
  const act = myTeam ? activeSlot(g, myTeam, answers) : -1;
  const imActive = !!myTeam && act !== -1 && members(g, myTeam)[act] === ctx.me;

  const out: HTMLElement[] = [];
  if (imActive && myTeam) {
    const key = `${g.round}:${myTeam}:${act}`;
    if (!cache || cache.key !== key) cache = { key, el: cupWidget(g.round, ctx.me, landedCount(raw, ctx.me, g.round)) };
    out.push(h('div', { class: `card card--flipcup fc-me fc-me--${myTeam.toLowerCase()}` }, head,
      h('div', { class: 'card-text' }, TEAM_NAME[myTeam])), cache.el);
  } else {
    cache = null;
    let line = 'Du er tilskuer i denne runde';
    if (myTeam) {
      const o = members(g, myTeam);
      const mineAt = act === -1 ? -1 : o.indexOf(ctx.me, act);
      if (act === -1) line = 'Jeres hold er færdigt – hep!';
      else if (mineAt === -1) line = `${name(o[act])} flipper`;
      else line = `${name(o[act])} flipper nu · du er nr. ${mineAt - act + 1} (${mineAt - act} før dig)`;
    }
    out.push(h('div', { class: `card card--flipcup${myTeam ? ` fc-me fc-me--${myTeam.toLowerCase()}` : ''}` }, head,
      h('div', { class: 'card-text' }, line),
      h('p', { class: 'quip' }, SIP)));
  }
  out.push(board(ctx, g, answers));
  const dbl = doubles(ctx, g);
  if (dbl.length) out.push(h('p', { class: 'hint center' }, `${dbl.join(' · ')} – så begge hold lander lige mange gange`));
  out.push(h('p', { class: 'hint center' }, tx(ctx, 'Bund koppen, så flip den. Første hold med alle landet vinder – taberne drikker 3 tår.')));
  if (host) {
    for (const t of ['A', 'B'] as Team[]) {
      const a = activeSlot(g, t, answers);
      if (a === -1) continue;
      out.push(hostBtn(ctx, `Spring over ${name(members(g, t)[a])}`, () => ctx.actions.flipcupSkip(t), `ghost fc-skip fc-skip--${t.toLowerCase()}`, false, 'next'));
    }
  }
  return out;
}
