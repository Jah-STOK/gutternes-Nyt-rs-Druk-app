import type { Card, CardType } from '../game/types';
import { getClient } from './supabase';
import { dbMessage } from './dbError';
import { parseHvemvar } from '../game/hvemvar';

export const DECK_KEY = 'gn_deck';
export const MIN_DECK = 10;
export const MAX_TEXT = 200;
/** Hvem var det? stores question + answers in one text; the DB allows 300. */
export const MAX_HVEMVAR_TEXT = 300;

export interface CustomRow {
  id: string;
  deck: string;
  type: CardType;
  text: string;
  created_at: string;
}

function checkDeck(deck: string): void {
  if (deck.length < MIN_DECK) throw new Error(`Kodeordet skal være mindst ${MIN_DECK} tegn`);
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient().rpc(fn, args);
  if (error) throw new Error(dbMessage(error));
  return data as T;
}

export async function listCards(deck: string): Promise<CustomRow[]> {
  checkDeck(deck);
  return (await rpc<CustomRow[]>('list_cards', { p_deck: deck })) ?? [];
}

export async function addCard(deck: string, type: CardType, text: string): Promise<CustomRow> {
  checkDeck(deck);
  const t = text.trim();
  if (!t) throw new Error('Skriv en tekst til kortet');
  const max = type === 'hvemvar' ? MAX_HVEMVAR_TEXT : MAX_TEXT;
  if (t.length > max) throw new Error(`Teksten må højst være ${max} tegn`);
  if (type === 'hvemvar') {
    const p = parseHvemvar(t);
    if (!p.question) throw new Error('Skriv et spørgsmål til kortet');
    if (!p.answers.length) throw new Error('Skriv mindst ét rigtigt svar');
  }
  return rpc<CustomRow>('add_card', { p_deck: deck, p_type: type, p_text: t });
}

export async function deleteCard(deck: string, id: string): Promise<void> {
  checkDeck(deck);
  await rpc<void>('delete_card', { p_deck: deck, p_id: id });
}

export function toCard(r: Pick<CustomRow, 'id' | 'type' | 'text'>): Card {
  const c: Card = { id: `c-${r.id}`, type: r.type, text: r.text };
  if (r.type === 'regel') c.rounds = 5;
  return c;
}

let cache: Card[] = [];

/** Fetches the saved deck's cards into the cache; any failure leaves defaults only. */
export async function loadCustomCards(): Promise<void> {
  try {
    const deck = localStorage.getItem(DECK_KEY);
    if (!deck) {
      cache = [];
      return;
    }
    // A hvemvar card without accepted answers can't be played.
    cache = (await listCards(deck)).filter((r) => r.type !== 'hvemvar' || parseHvemvar(r.text).answers.length > 0).map(toCard);
  } catch {
    /* keep the previous cache */
  }
}

export function getCustomCards(): Card[] {
  return cache;
}

/** Custom cards count double: each appears twice (ids -a / -b) so they are drawn more often. */
export function withCustom(defaults: Card[], custom: Card[]): Card[] {
  return [...defaults, ...custom.flatMap((c) => [{ ...c, id: `${c.id}-a` }, { ...c, id: `${c.id}-b` }])];
}
