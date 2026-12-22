/**
 * Tiny synthesized sound effects (Web Audio, no audio files). Everything is a silent no-op when the
 * browser has no AudioContext, when the player muted sound, or when audio is still locked.
 */
import { seatKey } from '../seat';

const KEY = seatKey('gn_sfx');
const VOL = 0.5;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function sfxOn(): boolean {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}

const listeners = new Set<() => void>();
/** Called whenever the Lydeffekter switch changes (menu toggle and the Flip the cup speaker stay in sync). */
export function onSfxChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setSfxOn(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked: stays in memory only */ }
  for (const fn of [...listeners]) { try { fn(); } catch { /* listener bug must not break the toggle */ } }
}

type Ctor = new () => AudioContext;
function audio(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const g = globalThis as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
    const C = g.AudioContext ?? g.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = VOL;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    ctx = null;
    return null;
  }
}

/** Call from a user gesture (pointerdown/click): creates and resumes the context so later sounds can play. */
export function unlockSfx(): void {
  const c = audio();
  if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
  if (c) scheduleIdle();
}

/** Shared context + master bus for the music engine (ignores the effects mute), resuming it if needed. */
export function audioBus(): { c: AudioContext; out: GainNode } | null {
  const c = audio();
  if (!c || !master) return null;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  return { c, out: master };
}

/* ---- idle suspend: nothing playing for a while -> suspend the context to save CPU/battery ---- */
let busyUntil = 0;
let musicBusy = false;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
const IDLE_MS = 20_000;

export function setMusicBusy(b: boolean): void {
  musicBusy = b;
  scheduleIdle();
}

function scheduleIdle(): void {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!ctx) return;
    if (musicBusy || ctx.currentTime < busyUntil) { scheduleIdle(); return; }
    if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
  }, IDLE_MS);
}

function touch(until: number): void {
  if (until > busyUntil) busyUntil = until;
  scheduleIdle();
}

/** Disconnect a voice's nodes once its source ended, so finished voices don't pile up in the graph. */
export function autoDisconnect(src: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
  src.onended = () => {
    try { src.disconnect(); for (const n of nodes) n.disconnect(); } catch { /* already gone */ }
  };
}

/** Context + master bus when sound is on and available. */
function ready(): { c: AudioContext; out: GainNode } | null {
  if (!sfxOn()) return null;
  const c = audio();
  if (!c || !master) return null;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  touch(c.currentTime + 2);
  return { c, out: master };
}

export function noiseBuf(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const len = Math.floor(c.sampleRate * 0.6);
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

export function noiseBurst(c: AudioContext, out: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, q = 1): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuf(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  autoDisconnect(src, f, g);
  src.start(t, Math.random() * 0.2);
  src.stop(t + dur + 0.02);
}

/** One plastic knock: pitched thud + short click. */
function knock(c: AudioContext, out: AudioNode, t: number, pitch: number, vol: number): void {
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(pitch, t);
  o.frequency.exponentialRampToValueAtTime(pitch * 0.45, t + 0.12);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o.connect(g).connect(out);
  autoDisconnect(o, g);
  o.start(t);
  o.stop(t + 0.16);
  noiseBurst(c, out, t, 0.03, 'highpass', 2200, 3500, vol * 0.8);
  noiseBurst(c, out, t, 0.06, 'bandpass', pitch * 3, pitch * 2, vol * 0.3, 2);
}

/** Filtered noise sweep for the cup flying up. `dur` in seconds, `delay` from now. */
export function whoosh(dur = 0.55, delay = 0): void {
  const r = ready();
  if (!r) return;
  const t = r.c.currentTime + delay;
  noiseBurst(r.c, r.out, t, dur, 'bandpass', 350, 2400, 0.35, 1.2);
  noiseBurst(r.c, r.out, t + dur * 0.55, dur * 0.5, 'bandpass', 2400, 500, 0.2, 1.2);
}

/** Cup lands mouth-down: a main hit and two softer bounces. */
export function clonk(delay = 0): void {
  const r = ready();
  if (!r) return;
  const t = r.c.currentTime + delay;
  knock(r.c, r.out, t, 210, 0.9);
  knock(r.c, r.out, t + 0.1, 260, 0.35);
  knock(r.c, r.out, t + 0.17, 300, 0.15);
}

/** Failed flip: a few irregular plastic knocks as the cup tips and rolls. */
export function clatter(delay = 0): void {
  const r = ready();
  if (!r) return;
  const t = r.c.currentTime + delay;
  const hits: [number, number, number][] = [[0, 240, 0.8], [0.09, 310, 0.45], [0.17, 270, 0.6], [0.3, 340, 0.3], [0.37, 290, 0.35], [0.52, 360, 0.18]];
  for (const [dt, p, v] of hits) knock(r.c, r.out, t + dt, p, v);
}

/* ======================= festive cues ======================= */

export type Cue = 'newCard' | 'myTurn' | 'tick' | 'reveal' | 'win' | 'fail' | 'ready' | 'join' | 'ended' | 'firework' | 'beep' | 'beepLast';

let duckHook: ((sec: number) => void) | null = null;
/** The music engine registers here to dip under effects. */
export function setDuckHook(fn: ((sec: number) => void) | null): void { duckHook = fn; }

interface ToneOpts { type?: OscillatorType; glide?: number; attack?: number; lp?: number }

/** One enveloped oscillator note. */
function tone(c: AudioContext, out: AudioNode, t: number, freq: number, dur: number, peak: number, o: ToneOpts = {}): void {
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + dur);
  const g = c.createGain();
  const a = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const nodes: AudioNode[] = [g];
  if (o.lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    osc.connect(f).connect(g);
    nodes.push(f);
  } else osc.connect(g);
  g.connect(out);
  autoDisconnect(osc, ...nodes);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

const N = (semi: number): number => 440 * Math.pow(2, semi / 12); // semitones from A4

const cues: Record<Cue, (c: AudioContext, out: AudioNode, t: number) => number> = {
  newCard(c, out, t) {
    noiseBurst(c, out, t, 0.16, 'bandpass', 1400, 4200, 0.22, 0.9);
    tone(c, out, t + 0.1, N(7), 0.08, 0.06, { type: 'triangle' });
    return 0.25;
  },
  myTurn(c, out, t) {
    tone(c, out, t, N(10), 0.3, 0.22, { type: 'triangle' });
    tone(c, out, t, N(22), 0.25, 0.05);
    tone(c, out, t + 0.13, N(15), 0.45, 0.24, { type: 'triangle' });
    tone(c, out, t + 0.13, N(27), 0.35, 0.05);
    return 0.6;
  },
  tick(c, out, t) { tone(c, out, t, 1000, 0.06, 0.18, { type: 'square', lp: 2400 }); return 0.1; },
  beep(c, out, t) { tone(c, out, t, 880, 0.12, 0.2, { type: 'triangle' }); return 0.15; },
  beepLast(c, out, t) { tone(c, out, t, 1320, 0.22, 0.25, { type: 'triangle' }); return 0.25; },
  reveal(c, out, t) {
    noiseBurst(c, out, t, 0.55, 'bandpass', 250, 3200, 0.3, 1.5);
    for (let i = 0; i < 10; i++) {
      const dt = i * 0.055;
      noiseBurst(c, out, t + dt, 0.05, 'highpass', 1800, 2200, 0.05 + i * 0.012);
    }
    const h0 = t + 0.6;
    tone(c, out, h0, 150, 0.22, 0.5, { glide: 55 });
    noiseBurst(c, out, h0, 0.25, 'bandpass', 3000, 1500, 0.22);
    tone(c, out, h0, N(3), 0.35, 0.1, { type: 'triangle' });
    tone(c, out, h0, N(7), 0.35, 0.1, { type: 'triangle' });
    return 0.9;
  },
  win(c, out, t) {
    [0, 4, 7, 12].forEach((s, i) => tone(c, out, t + i * 0.07, N(3 + s), 0.3, 0.2, { type: 'triangle' }));
    tone(c, out, t + 0.28, N(27), 0.4, 0.07);
    noiseBurst(c, out, t + 0.25, 0.4, 'highpass', 6000, 9000, 0.06);
    return 0.7;
  },
  fail(c, out, t) {
    tone(c, out, t, N(-2), 0.22, 0.2, { type: 'triangle', lp: 1200 });
    tone(c, out, t + 0.16, N(-7), 0.32, 0.2, { type: 'triangle', lp: 1000, glide: N(-8) });
    return 0.5;
  },
  ready(c, out, t) { tone(c, out, t, 520, 0.09, 0.2, { glide: 900 }); return 0.12; },
  join(c, out, t) {
    tone(c, out, t, 680, 0.08, 0.16, { glide: 1000 });
    tone(c, out, t + 0.07, 1020, 0.08, 0.12, { glide: 1400 });
    return 0.2;
  },
  ended(c, out, t) {
    const seq: [number, number, number][] = [[0, 3, 0.16], [0.17, 3, 0.16], [0.34, 7, 0.16], [0.51, 12, 0.7]];
    for (const [dt, s, d] of seq) {
      tone(c, out, t + dt, N(s), d, 0.2, { type: 'triangle', attack: 0.012 });
      tone(c, out, t + dt, N(s - 12), d, 0.1, { type: 'sine' });
    }
    for (const s of [7, 10, 15]) tone(c, out, t + 0.51, N(s), 0.8, 0.07, { type: 'triangle' });
    return 1.3;
  },
  firework(c, out, t) {
    tone(c, out, t, 90, 0.3, 0.4, { glide: 40 });
    noiseBurst(c, out, t, 0.35, 'lowpass', 1800, 200, 0.4);
    for (let i = 0; i < 12; i++) {
      const dt = 0.06 + Math.random() * 0.7;
      tone(c, out, t + dt, 2200 + Math.random() * 3000, 0.05, 0.035, { type: 'square', lp: 6000 });
    }
    return 0.9;
  },
};

/** Play a festive cue (silent when muted/unavailable). `delay` in seconds. Never throws. */
export function playCue(name: Cue, delay = 0): void {
  try {
    const r = ready();
    if (!r) return;
    const t = r.c.currentTime + delay;
    const len = cues[name](r.c, r.out, t);
    touch(t + len + 0.5);
    duckHook?.(len + delay);
  } catch { /* audio must never break the game */ }
}

/** Midnight countdown beep for the seconds left (10..1); the last one is higher. */
export function countdownBeep(left: number): void {
  playCue(left <= 1 ? 'beepLast' : 'beep');
}

/** Three staggered firework bursts. */
export function fireworkBurst(): void {
  playCue('firework');
  playCue('firework', 0.7);
  playCue('firework', 1.5);
}
