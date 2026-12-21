import { serverNow } from '../net/room';

/** Milliseconds from `now` to the next local 00:00 (a full day at exactly 00:00:00.000). */
export function msToMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** True only on New Year: 31 Dec 23:59:00 (inclusive) to 1 Jan 00:05:00 (exclusive), local time. */
export function isMidnightWindow(now: Date): boolean {
  const h = now.getHours();
  const m = now.getMinutes();
  const nye = now.getMonth() === 11 && now.getDate() === 31;
  const jan1 = now.getMonth() === 0 && now.getDate() === 1;
  return (nye && h === 23 && m === 59) || (jan1 && h === 0 && m < 5);
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** "⏳ 3 dage 06:12:44 til 2027" (days only while more than 24 h remain, else "⏳ 02:14:07 til 2027"). */
export function countdownLabel(now: Date): string {
  if (now.getMonth() === 0 && now.getDate() === 1) return 'Godt nytår! 🎆';
  const year = now.getFullYear() + 1;
  const ms = Math.max(0, new Date(year, 0, 1).getTime() - now.getTime());
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hh = Math.floor(total / 3600) % 24;
  const days_ = days > 0 ? `${days} ${days === 1 ? 'dag' : 'dage'} ` : '';
  return `⏳ ${days_}${pad(hh)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)} til ${year}`;
}

export type MidnightPhase = { kind: 'none' } | { kind: 'seconds'; left: number } | { kind: 'fireworks' };

/** Which overlay stage applies right now (23:59:xx → seconds left 60..1, 00:00–00:05 → fireworks). */
export function midnightPhase(now: Date): MidnightPhase {
  if (!isMidnightWindow(now)) return { kind: 'none' };
  if (now.getHours() === 23) return { kind: 'seconds', left: 60 - now.getSeconds() };
  return { kind: 'fireworks' };
}

/** Current time; `?now=2026-12-31T23:59:50` overrides it in dev builds only (clock keeps ticking from there). */
let offset: number | undefined;
function computeOffset(): number {
  if (!import.meta.env.DEV || typeof location === 'undefined') return 0;
  const v = new URLSearchParams(location.search).get('now');
  const t = v ? new Date(v).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t - Date.now();
}
/** Server clock (same on every phone), unless the DEV override is in use. */
export function appNow(): Date {
  offset ??= computeOffset();
  return new Date(offset ? Date.now() + offset : serverNow());
}
