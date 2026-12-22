/**
 * Test table (test.html): several real copies of the app side by side, each its own player (?seat=N).
 * Autopilot is a bot in this page that looks at a phone's screen and taps what a player would tap.
 * Not linked from the app; real phones never load this.
 */
import './testbord.css';
import { pickAction, type Act } from './autopilot';
import { isNew, send, type Detail } from './report';
import { createWatcher, roundOf, screenText, type PhoneView, type Problem } from './watch';

const BASE = import.meta.env.BASE_URL;
const MAX = 20;
const CODE = /^[A-Z0-9]{4}$/;
const SPEED: Record<string, [number, number]> = { Langsom: [2200, 4000], Normal: [900, 2200], Hurtig: [300, 900] };

type Seat = { n: number; frame: HTMLIFrameElement; auto: boolean; leaving: boolean; btn: HTMLButtonElement; status: HTMLElement; timer: number; last: Map<string, number>; log: string[] };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

let count = Math.min(MAX, Math.max(2, Number(localStorage.getItem('gn_test_count')) || 4));
let speed = localStorage.getItem('gn_test_speed') ?? 'Normal';
if (!SPEED[speed]) speed = 'Normal';
const seats: Seat[] = [];

const codeInput = el('input', { type: 'text', placeholder: 'Rumkode', maxLength: 4, title: 'Bots deltager i dette rum. Udfyldes selv, når telefon 1 opretter et spil.' });
const main = el('main');

function prepareSeat(n: number): void {
  // Bots are quiet and named; only phone 1 (you) keeps sound and its own name.
  if (n === 1) return;
  if (localStorage.getItem(`gn_sfx@${n}`) === null) localStorage.setItem(`gn_sfx@${n}`, '0');
  if (localStorage.getItem(`gn_music@${n}`) === null) localStorage.setItem(`gn_music@${n}`, 'off');
  if (!localStorage.getItem(`gn_name@${n}`)) localStorage.setItem(`gn_name@${n}`, `Bot ${n}`);
}

/** The room the bots should be in: the typed code (your own phone), else phone 1's room – also when a game is already running. */
function roomCode(): string {
  const typed = codeInput.value.trim().toUpperCase();
  if (typed) return CODE.test(typed) ? typed : '';
  const c = sessionStorage.getItem('gn_last_room@1') ?? '';
  return CODE.test(c) ? c : '';
}

const watcher = createWatcher();
const list = el('ol', { className: 'reports' });
const badge = el('span', { className: 'badge', textContent: 'Ingen problemer fundet' });
let found = 0;

function view(s: Seat): PhoneView {
  const doc = s.frame.contentDocument;
  const text = screenText(doc?.body?.innerText ?? '');
  return { seat: s.n, auto: s.auto, room: seatRoom(s.n), round: roundOf(text, doc?.querySelector<HTMLElement>('[data-round]')?.dataset.round), text: text.slice(0, 500), toast: doc?.querySelector('.toast, .error:not(:empty)')?.textContent?.trim().slice(0, 200) ?? '' };
}

function report(p: Problem): void {
  if (!isNew(p)) return;
  found++;
  badge.textContent = found === 1 ? '1 problem meldt' : `${found} problemer meldt`;
  badge.classList.add('on');
  const state = el('span', { textContent: ' – sender…' });
  list.prepend(el('li', {}, `${new Date().toLocaleTimeString('da-DK')} ${p.message}`, state));
  const detail: Detail = {
    // 20 phones must fit in one report.
    phones: seats.map((s) => { const v = view(s); return { ...v, text: v.text.slice(0, s.n === p.seat || s.n === 1 ? 500 : 160), status: s.status.textContent ?? '', log: s.log.slice(s.n === p.seat ? -12 : -4) }; }),
    speed, count,
    build: seats[0]?.frame.contentDocument?.querySelector('script[type=module]')?.getAttribute('src')?.split('/').pop() ?? '',
    browser: navigator.userAgent.slice(0, 200), size: `${innerWidth}x${innerHeight}`,
  };
  void send(p, detail).then((ok) => { state.textContent = ok ? ' – sendt ✓' : ' – kunne ikke sendes (tag et skærmbillede)'; });
}

/** Errors inside a phone: crashes, rejected promises and console errors. */
function listen(s: Seat): void {
  const win = s.frame.contentWindow as (Window & typeof globalThis) | null;
  if (!win || !s.frame.src) return;
  const crash = (what: string) => report({ kind: 'programfejl', seat: s.n, message: what.slice(0, 600) });
  win.addEventListener('error', (e) => { if (e.message) crash(`${e.message} (${e.filename.split('/').pop()}:${e.lineno}:${e.colno})`); });
  win.addEventListener('unhandledrejection', (e) => crash(`Afvist: ${String((e.reason as Error)?.stack ?? e.reason)}`));
  const orig = win.console.error.bind(win.console);
  win.console.error = (...a: unknown[]) => { orig(...a); crash(a.map((x) => String((x as Error)?.stack ?? x)).join(' ')); };
}

window.setInterval(() => {
  // A hidden tab slows every phone down; that is the browser, not the game.
  if (document.hidden) return;
  const ready = seats.filter((s) => s.frame.contentDocument?.readyState === 'complete' && s.frame.src);
  for (const p of watcher.check(ready.map(view), roomCode(), Date.now())) report(p);
}, 1000);

function setValue(win: Window & typeof globalThis, input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = input instanceof win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(input, value);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
  input.dispatchEvent(new win.Event('change', { bubbles: true }));
}

function hold(win: Window & typeof globalThis, target: HTMLElement, ms: number): void {
  const opts = { bubbles: true, pointerId: 7, isPrimary: true, pointerType: 'touch', button: 0 };
  target.dispatchEvent(new win.PointerEvent('pointerdown', opts));
  window.setTimeout(() => target.dispatchEvent(new win.PointerEvent('pointerup', opts)), ms);
}

function run(seat: Seat, act: Act): void {
  const win = seat.frame.contentWindow as (Window & typeof globalThis) | null;
  if (!win) return;
  seat.last.set(act.key, Date.now());
  const v = view(seat);
  seat.log.push(`${new Date().toISOString().slice(11, 19)} r${v.round ?? '-'} ${act.label}`);
  if (seat.log.length > 30) seat.log.shift();
  const dead = watcher.tap(seat.n, act.key, v.text, Date.now());
  if (dead) report(dead);
  seat.status.textContent = act.label;
  if (act.fill) for (const [input, v] of act.fill) setValue(win, input, v);
  if (act.hold) { hold(win, act.hold.el, act.hold.ms); return; }
  const clicks = act.clicks ?? [];
  clicks.forEach((b, i) => window.setTimeout(() => b.click(), i * 140));
}

const seatRoom = (n: number): string => sessionStorage.getItem(`gn_last_room@${n}`) ?? '';

/** Taps "Forlad spil"; the app may be busy, so tick repeats it until the phone is out. */
function leaveGame(seat: Seat): void {
  const b = [...(seat.frame.contentDocument?.querySelectorAll('button') ?? [])].find((x) => /Forlad spil/.test(x.textContent ?? ''));
  seat.status.textContent = 'Forlader spillet';
  b?.click();
}

function tick(seat: Seat): void {
  window.clearTimeout(seat.timer);
  const room = seatRoom(seat.n);
  if (seat.leaving && !room) { seat.leaving = false; seat.last.clear(); paintAuto(seat); }
  const target = roomCode();
  // A bot left behind in another room (you typed a new code or made a new game) moves to the right one.
  const wrong = seat.auto && seat.n !== 1 && !!target && !!room && room !== target;
  if (seat.leaving || wrong) {
    leaveGame(seat);
    seat.timer = window.setTimeout(() => tick(seat), 1200);
    return;
  }
  if (!seat.auto) return;
  try {
    const doc = seat.frame.contentDocument;
    if (doc?.body) {
      const act = pickAction(doc, { seat: seat.n, code: target, recent: seat.last });
      if (act) run(seat, act);
      else seat.status.textContent = 'Venter…';
    }
  } catch (e) {
    seat.status.textContent = 'Fejl: ' + String(e).slice(0, 80);
    report({ kind: 'bot-fejl', seat: seat.n, message: String((e as Error)?.stack ?? e).slice(0, 600) });
  }
  const [lo, hi] = SPEED[speed];
  seat.timer = window.setTimeout(() => tick(seat), lo + Math.random() * (hi - lo));
}

function paintAuto(seat: Seat): void {
  seat.btn.textContent = seat.auto ? '🤖 Autopilot til' : 'Autopilot fra';
  seat.btn.classList.toggle('on', seat.auto);
  seat.btn.setAttribute('aria-pressed', String(seat.auto));
  if (!seat.auto) seat.status.textContent = seat.n === 1 ? 'Det er dig – tryk selv' : 'Du styrer selv';
}

function makeSeat(n: number): Seat {
  prepareSeat(n);
  const frame = el('iframe', { title: `Telefon ${n}` });
  // 20 copies at once would choke the browser: load them one after another.
  window.setTimeout(() => { frame.src = `${BASE}?seat=${n}`; }, (n - 1) * 150);
  frame.setAttribute('allow', 'autoplay');
  // The app asks "are you sure?" before leaving; bots always say yes.
  frame.addEventListener('load', () => { try { (frame.contentWindow as Window).confirm = () => true; } catch { /* ignore */ } });
  frame.addEventListener('load', () => listen(seat));
  const btn = el('button', { type: 'button' });
  const status = el('div', { className: 'status' });
  const reload = el('button', { type: 'button', textContent: '↻', title: 'Genindlæs telefonen' });
  const seat: Seat = { n, frame, auto: n !== 1, leaving: false, btn, status, timer: 0, last: new Map(), log: [] };
  btn.onclick = () => { seat.auto = !seat.auto; paintAuto(seat); tick(seat); };
  reload.onclick = () => frame.contentWindow?.location.reload();
  main.append(el('section', { className: 'phone' },
    el('div', { className: 'bar' }, el('strong', { textContent: n === 1 ? 'Dig (vært)' : `Telefon ${n}` }), btn, reload),
    el('div', { className: 'screen' }, frame),
    status));
  paintAuto(seat);
  window.setTimeout(() => tick(seat), 1500 + n * 300);
  return seat;
}

/** Adds or removes phones at the end, so a running game (and phone 1, the host) is left alone. */
function build(): void {
  while (seats.length > count) {
    const s = seats.pop()!;
    s.auto = false;
    window.clearTimeout(s.timer);
    s.frame.closest('.phone')?.remove();
  }
  for (let n = seats.length + 1; n <= count; n++) seats.push(makeSeat(n));
}

function header(): HTMLElement {
  const countSel = el('select', { title: 'Antal telefoner' });
  for (let i = 2; i <= MAX; i++) countSel.append(el('option', { value: String(i), textContent: `${i} telefoner`, selected: i === count }));
  countSel.onchange = () => { count = Number(countSel.value); localStorage.setItem('gn_test_count', String(count)); build(); };

  const speedSel = el('select', { title: 'Hvor hurtigt bots trykker' });
  for (const k of Object.keys(SPEED)) speedSel.append(el('option', { value: k, textContent: `Bots: ${k}`, selected: k === speed }));
  speedSel.onchange = () => { speed = speedSel.value; localStorage.setItem('gn_test_speed', speed); };

  const size = el('input', { type: 'range', min: '0.4', max: '1', step: '0.02', value: localStorage.getItem('gn_test_size') ?? '0.62', title: 'Størrelse' });
  const applySize = () => { document.documentElement.style.setProperty('--s', size.value); localStorage.setItem('gn_test_size', size.value); };
  size.oninput = applySize;
  applySize();

  const allOn = el('button', { type: 'button', textContent: 'Autopilot på alle bots' });
  allOn.onclick = () => { for (const s of seats) if (s.n !== 1) { s.auto = true; s.leaving = false; paintAuto(s); tick(s); } };
  const allOff = el('button', { type: 'button', textContent: 'Stop alle bots' });
  allOff.onclick = () => { for (const s of seats) { s.auto = false; paintAuto(s); tick(s); } };
  const leave = el('button', { type: 'button', textContent: 'Bots forlader spillet' });
  leave.onclick = () => {
    for (const s of seats) {
      if (s.n === 1) continue;
      s.auto = false; paintAuto(s); s.leaving = true; tick(s);
    }
  };

  const note = el('input', { type: 'text', className: 'note', placeholder: 'Så du noget forkert? Skriv det her…', maxLength: 800 });
  const sendNote = el('button', { type: 'button', textContent: 'Meld problem' });
  sendNote.onclick = () => { const m = note.value.trim(); if (!m) { note.focus(); return; } report({ kind: 'fra-dig', message: m }); note.value = ''; };
  note.onkeydown = (e) => { if (e.key === 'Enter') sendNote.click(); };

  return el('header', {},
    el('h1', { textContent: '🧪 Testbord' }),
    countSel, speedSel, el('label', {}, 'Størrelse', size),
    el('label', {}, 'Rum', codeInput), allOn, allOff, leave,
    el('div', { className: 'report-row' }, note, sendNote, badge), list,
    el('p', { className: 'help', textContent:
      'Telefon 1 er dig: opret et spil der. Bots med autopilot deltager selv og trykker Klar, stemmer, svarer, giver tårer og flipper koppen. '
      + 'Vælg lege og kort i telefon 1. Vil du spille fra din egen telefon, så skriv rumkoden i feltet "Rum", så går bots ind i dit rum. '
      + 'Slå autopilot fra på en telefon for selv at prøve den rolle.' }));
}

document.body.append(header(), main);
build();
