import { describe, it, expect, beforeEach } from 'vitest';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

import { setClientForTests } from './supabase';
import { listCards, addCard, deleteCard, loadCustomCards, getCustomCards, withCustom, DECK_KEY } from './cards';
import type { Card } from '../game/types';

function fake(result: { data?: any; error?: any } = { data: [], error: null }) {
  const calls: { fn: string; args: any }[] = [];
  setClientForTests({
    rpc: async (fn: string, args: any) => {
      calls.push({ fn, args });
      return { data: result.data ?? null, error: result.error ?? null };
    },
  });
  return calls;
}

beforeEach(() => { store.clear(); setClientForTests(null); });

describe('rpc wrappers', () => {
  it('listCards calls list_cards', async () => {
    const calls = fake({ data: [{ id: 'u1', deck: 'hemmeligt-kodeord', type: 'mest', text: 'x', created_at: '' }] });
    const r = await listCards('hemmeligt-kodeord');
    expect(calls).toEqual([{ fn: 'list_cards', args: { p_deck: 'hemmeligt-kodeord' } }]);
    expect(r).toHaveLength(1);
  });
  it('addCard calls add_card with trimmed text', async () => {
    const calls = fake({ data: { id: 'u1', deck: 'hemmeligt-kodeord', type: 'aldrig', text: 'hej', created_at: '' } });
    await addCard('hemmeligt-kodeord', 'aldrig', '  hej ');
    expect(calls[0]).toEqual({ fn: 'add_card', args: { p_deck: 'hemmeligt-kodeord', p_type: 'aldrig', p_text: 'hej' } });
  });
  it('deleteCard calls delete_card', async () => {
    const calls = fake();
    await deleteCard('hemmeligt-kodeord', 'u1');
    expect(calls[0]).toEqual({ fn: 'delete_card', args: { p_deck: 'hemmeligt-kodeord', p_id: 'u1' } });
  });
  it('validates deck password before calling', async () => {
    const calls = fake();
    await expect(listCards('abc')).rejects.toThrow('Kodeordet skal være mindst 10 tegn');
    await expect(addCard('abc', 'mest', 'x')).rejects.toThrow('Kodeordet skal være mindst 10 tegn');
    await expect(deleteCard('abc', 'u')).rejects.toThrow('Kodeordet skal være mindst 10 tegn');
    expect(calls).toHaveLength(0);
  });
  it('validates text', async () => {
    const calls = fake();
    await expect(addCard('hemmeligt-kodeord', 'mest', '   ')).rejects.toThrow('Skriv en tekst');
    await expect(addCard('hemmeligt-kodeord', 'mest', 'x'.repeat(201))).rejects.toThrow('må højst være 200 tegn');
    expect(calls).toHaveLength(0);
  });
  it('hvemvar: 300 chars fit, needs a question and at least one answer', async () => {
    const calls = fake();
    const long = `${'q'.repeat(200)} || ${'a'.repeat(90)}`;
    await addCard('hemmeligt-kodeord', 'hvemvar', long);
    expect(calls).toHaveLength(1);
    await expect(addCard('hemmeligt-kodeord', 'hvemvar', 'x'.repeat(301))).rejects.toThrow('må højst være 300 tegn');
    await expect(addCard('hemmeligt-kodeord', 'hvemvar', 'Hvem? ||  ')).rejects.toThrow('mindst ét rigtigt svar');
    await expect(addCard('hemmeligt-kodeord', 'hvemvar', ' || Kasper')).rejects.toThrow('spørgsmål');
  });
  it('surfaces rpc errors', async () => {
    fake({ error: { message: 'boom' } });
    await expect(listCards('hemmeligt-kodeord')).rejects.toThrow('Noget gik galt');
  });
});

describe('custom card cache', () => {
  it('maps rows to cards; regel gets 5 rounds', async () => {
    localStorage.setItem(DECK_KEY, 'hemmeligt-kodeord');
    fake({ data: [
      { id: 'a1', type: 'mest', text: 'M' },
      { id: 'b2', type: 'regel', text: 'R' },
    ] });
    await loadCustomCards();
    expect(getCustomCards()).toEqual([
      { id: 'c-a1', type: 'mest', text: 'M' },
      { id: 'c-b2', type: 'regel', text: 'R', rounds: 5 },
    ]);
  });
  it('empty without deck, and on errors', async () => {
    fake({ data: [{ id: 'a1', type: 'mest', text: 'M' }] });
    await loadCustomCards();
    expect(getCustomCards()).toEqual([]);
    localStorage.setItem(DECK_KEY, 'hemmeligt-kodeord');
    fake({ error: { message: 'down' } });
    await loadCustomCards();
    expect(getCustomCards()).toEqual([]);
  });
});

describe('withCustom', () => {
  it('appends each custom card twice with -a/-b ids', () => {
    const d: Card[] = [{ id: 'd1', type: 'mest', text: 'D' }];
    const c: Card[] = [{ id: 'c-1', type: 'regel', text: 'R', rounds: 5 }];
    expect(withCustom(d, c)).toEqual([
      d[0],
      { id: 'c-1-a', type: 'regel', text: 'R', rounds: 5 },
      { id: 'c-1-b', type: 'regel', text: 'R', rounds: 5 },
    ]);
  });
  it('returns defaults when no custom', () => {
    const d: Card[] = [{ id: 'd1', type: 'mest', text: 'D' }];
    expect(withCustom(d, [])).toEqual(d);
  });
});
