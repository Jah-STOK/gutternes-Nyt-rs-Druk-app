/**
 * Tiny synthesized sound effects (Web Audio, no audio files). Everything is a silent no-op when the
 * browser has no AudioContext, when the player muted sound, or when audio is still locked.
 */
const KEY = 'gn_sfx';
const VOL = 0.5;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function sfxOn(): boolean {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}

export function setSfxOn(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked: stays in memory only */ }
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
}

/** Context + master bus when sound is on and available. */
function ready(): { c: AudioContext; out: GainNode } | null {
  if (!sfxOn()) return null;
  const c = audio();
  if (!c || !master) return null;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  return { c, out: master };
}

function noiseBuf(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const len = Math.floor(c.sampleRate * 0.6);
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

function noiseBurst(c: AudioContext, out: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, q = 1): void {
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
