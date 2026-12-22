import { describe, expect, it } from 'vitest';
import { ALL_READY_MS, createWatcher, DEAD_TAPS, LONELY_MS, OUT_OF_SYNC_MS, roundOf, screenText, STILL_MS, type PhoneView } from './watch';

const phone = (seat: number, o: Partial<PhoneView> = {}): PhoneView => ({ seat, auto: seat !== 1, room: 'ABCD', round: 3, text: `Kort 3 noget ${seat}`, toast: '', ...o });
const kinds = (ps: { kind: string }[]) => ps.map((p) => p.kind);

describe('watcher', () => {
  it('reads round and strips the clock', () => {
    expect(screenText('⏳ 9 dage 16:11:03 til 2027\nRum ABCD\nKORT 12')).toBe('Rum ABCD KORT 12');
    expect(roundOf('Rum ABCD KORT 12')).toBe(12);
    expect(roundOf('RUNDE 4 QUIZ')).toBe(4);
    expect(roundOf('Lobby')).toBeNull();
    expect(roundOf('KORT 7', '16')).toBe(16); // the card number and the round differ after a mini-game
    expect(roundOf('VANDFALD Anders starter', '16')).toBe(16); // mini-games show no number
    expect(roundOf('Lobby', '0')).toBeNull();
  });
  it('is silent in a healthy game, also while a person is thinking', () => {
    const w = createWatcher();
    for (let t = 0; t < STILL_MS * 3; t += 1000) expect(w.check([phone(1), phone(2)], 'ABCD', t)).toEqual([]);
  });
  it('reports a phone that stays behind, but not a short delay', () => {
    const w = createWatcher();
    const late = [phone(1, { round: 4 }), phone(2)];
    expect(w.check(late, 'ABCD', 0)).toEqual([]);
    expect(w.check([phone(1), phone(2)], 'ABCD', 5000)).toEqual([]);
    expect(w.check(late, 'ABCD', 6000)).toEqual([]);
    expect(w.check(late, 'ABCD', 6000 + OUT_OF_SYNC_MS - 1)).toEqual([]);
    expect(kinds(w.check(late, 'ABCD', 6000 + OUT_OF_SYNC_MS))).toEqual(['ude-af-trit']);
  });
  it('reports everybody ready without moving on', () => {
    const w = createWatcher();
    const p = [phone(1, { text: 'Kort 3 Klar: 2/2' })];
    w.check(p, 'ABCD', 0);
    expect(kinds(w.check(p, 'ABCD', ALL_READY_MS))).toEqual(['gaar-ikke-videre']);
  });
  it('reports a bot that cannot join and a game that stands still', () => {
    const w = createWatcher();
    const out = [phone(1), phone(2, { room: '', round: null, text: 'Rumkode' })];
    w.check(out, 'ABCD', 0);
    expect(kinds(w.check(out, 'ABCD', LONELY_MS))).toEqual(['kan-ikke-deltage']);
    const all = [phone(1, { auto: true }), phone(2)];
    const v = createWatcher();
    v.check(all, 'ABCD', 0);
    expect(kinds(v.check(all, 'ABCD', STILL_MS))).toEqual(['gaaet-i-staa']);
  });
  it('reports a dead button once, never re-votes', () => {
    const w = createWatcher();
    const r = Array.from({ length: DEAD_TAPS + 2 }, (_, i) => w.tap(2, 'ready', 'Kort 3', i * 3000));
    expect(r.filter(Boolean)).toHaveLength(1);
    expect(Array.from({ length: 6 }, (_, i) => w.tap(4, 'giv-send', 'Kort 3', i * 300)).filter(Boolean)).toEqual([]);
    expect(Array.from({ length: 9 }, (_, i) => w.tap(3, 'opt:x', 'Kort 3', i * 9000)).filter(Boolean)).toEqual([]);
  });
});
