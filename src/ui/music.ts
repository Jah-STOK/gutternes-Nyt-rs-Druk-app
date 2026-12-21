/**
 * Waiting music: an original synthesized loop (4 bars, ~104 BPM: Cmaj7 – Am7 – Fmaj7 – G6) with soft pad,
 * pluck arpeggio, bass, light kick and hi-hat. Scheduled with a look-ahead on the AudioContext clock; the
 * timer only refills the window, so timer jitter never shifts the beat. Silent no-op without Web Audio.
 */
import { audioBus, noiseBuf, autoDisconnect, setDuckHook, setMusicBusy } from './sfx';
import { getMusicPref, musicWanted } from './musicPref';

const BPM = 104;
const STEP = 60 / BPM / 4; // one 16th
const LOOKAHEAD = 0.6;
const PUMP_MS = 120;
const FADE_IN = 1.5;
const FADE_OUT = 1.2;
export const LEVEL_LOBBY = 1;
export const LEVEL_GAME = 0.4;

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

interface Chord { bass: number; pad: number[]; arp: number[] }
const PROG: Chord[] = [
  { bass: 36, pad: [64, 67, 71], arp: [72, 76, 79, 83] }, // Cmaj7
  { bass: 33, pad: [64, 67, 72], arp: [69, 72, 76, 79] }, // Am7
  { bass: 29, pad: [65, 69, 72], arp: [69, 72, 76, 77] }, // Fmaj7
  { bass: 31, pad: [62, 67, 71], arp: [67, 71, 74, 76] }, // G6
];
const ARP_STEPS: Record<number, number> = { 0: 0, 2: 1, 3: 2, 6: 3, 8: 2, 10: 1, 11: 2, 14: 3 }; // 16th index -> arp note index

let bus: { c: AudioContext; out: GainNode; music: GainNode; duck: GainNode } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let nextTime = 0;
let step = 0;
let target: number | null = null; // desired level, null = silent
let gesture = false;
let hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
let lastCtx: { phase: string; host: boolean } | null = null;

function makeBus(): typeof bus {
  if (bus) return bus;
  const a = audioBus();
  if (!a) return null;
  const music = a.c.createGain();
  const duck = a.c.createGain();
  music.gain.value = 0.0001;
  music.connect(duck).connect(a.out);
  bus = { c: a.c, out: a.out, music, duck };
  return bus;
}

function voice(b: NonNullable<typeof bus>, t: number, freq: number, dur: number, peak: number, type: OscillatorType, attack: number, lp: number, glide?: number): void {
  const c = b.c;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lp;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(b.music);
  autoDisconnect(o, f, g);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hat(b: NonNullable<typeof bus>, t: number, peak: number): void {
  const c = b.c;
  const s = c.createBufferSource();
  s.buffer = noiseBuf(c);
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = c.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f).connect(g).connect(b.music);
  autoDisconnect(s, f, g);
  s.start(t, Math.random() * 0.3);
  s.stop(t + 0.07);
}

/** Schedule everything that happens on one 16th step. Exported for tests. */
export function scheduleStep(b: NonNullable<typeof bus>, t: number, idx: number): void {
  const bar = Math.floor(idx / 16) % 4;
  const s = idx % 16;
  const ch = PROG[bar];
  if (s === 0) {
    const dur = STEP * 16 * 1.05;
    for (const m of ch.pad) voice(b, t, mtof(m), dur, 0.03, 'triangle', 0.35, 1400);
    voice(b, t, mtof(ch.bass), STEP * 6, 0.16, 'sine', 0.02, 400);
  }
  if (s === 7) voice(b, t, mtof(ch.bass), STEP * 2.5, 0.09, 'sine', 0.02, 400);
  if (s === 10) voice(b, t, mtof(ch.bass + 7), STEP * 3, 0.09, 'sine', 0.02, 400);
  const a = ARP_STEPS[s];
  if (a !== undefined) voice(b, t, mtof(ch.arp[a]), STEP * 3, 0.045, 'triangle', 0.006, 3200);
  if (s === 0 || s === 8 || (s === 10 && bar % 2 === 1)) voice(b, t, 120, 0.16, s === 10 ? 0.14 : 0.3, 'sine', 0.004, 400, 45);
  if (s % 2 === 0) hat(b, t, s % 4 === 2 ? 0.05 : 0.022);
}

function pump(): void {
  timer = undefined;
  if (!running || !bus) return;
  const c = bus.c;
  if (nextTime < c.currentTime) nextTime = c.currentTime + 0.05; // after a suspend/stall: resync instead of burst-catching-up
  while (nextTime < c.currentTime + LOOKAHEAD) {
    scheduleStep(bus, nextTime, step);
    nextTime += STEP;
    step = (step + 1) % 64;
  }
  timer = setTimeout(pump, PUMP_MS);
}

function fadeTo(level: number, tc: number): void {
  if (!bus) return;
  const now = bus.c.currentTime;
  bus.music.gain.cancelScheduledValues(now);
  bus.music.gain.setTargetAtTime(Math.max(level, 0.0001), now, tc);
}

function start(level: number): void {
  clearTimeout(stopTimer);
  stopTimer = undefined;
  const b = makeBus();
  if (!b) return;
  if (running) { fadeTo(level, 0.8); return; }
  running = true;
  setMusicBusy(true);
  nextTime = b.c.currentTime + 0.1;
  step = 0;
  const now = b.c.currentTime;
  b.music.gain.cancelScheduledValues(now);
  b.music.gain.setValueAtTime(0.0001, now);
  b.music.gain.linearRampToValueAtTime(level, now + FADE_IN);
  pump();
}

function stop(): void {
  if (!running) return;
  running = false;
  clearTimeout(timer);
  timer = undefined;
  fadeTo(0, FADE_OUT / 3);
  clearTimeout(stopTimer);
  stopTimer = setTimeout(() => { if (!running) setMusicBusy(false); }, (FADE_OUT + 0.8) * 1000);
}

function apply(): void {
  try {
    if (target !== null && gesture && !hidden) start(target);
    else stop();
  } catch { /* audio must never break the app */ }
}

/** Where the player is (null = not in a room): decides whether music plays and how loud. */
export function syncMusic(ctx: { phase: string; host: boolean } | null): void {
  lastCtx = ctx;
  const on = !!ctx && ctx.phase !== 'ended' && musicWanted(getMusicPref(), ctx.host);
  target = on ? (ctx!.phase === 'lobby' ? LEVEL_LOBBY : LEVEL_GAME) : null;
  apply();
}

/** Re-evaluate after the preference changed (menu toggle). */
export function refreshMusic(): void { syncMusic(lastCtx); }

/** True after the first user gesture (browsers refuse audio before that). */
export function musicGesture(): void {
  if (gesture) return;
  gesture = true;
  apply();
}

export function musicPlaying(): boolean { return running; }

/** Dip the music under an effect. */
function duck(sec: number): void {
  if (!running || !bus) return;
  const t = bus.c.currentTime;
  const d = bus.duck.gain;
  d.cancelScheduledValues(t);
  d.setTargetAtTime(0.35, t, 0.03);
  d.setTargetAtTime(1, t + Math.min(sec, 1.5), 0.35);
}

export function initMusic(): void {
  setDuckHook((s) => { try { duck(s); } catch { /* ignore */ } });
  if (typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', () => {
    hidden = document.visibilityState === 'hidden';
    apply();
  });
}
