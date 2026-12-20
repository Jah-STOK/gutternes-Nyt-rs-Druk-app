import type { KongenRound } from './types';
import { newDeck, rankOf } from './cards52';

type Rng = () => number;

/** Cheeky behaviour-based groups for the "4 = Gruppe" card (8+). Never about appearance or identity. */
export const GROUPS = [
  "alle der har sendt en SMS til en eks i år",
  "alle der har ghostet nogen",
  "alle der har grædt til en reklame",
  "alle der har sovet i tøjet i weekenden",
  "alle der aldrig har holdt et nytårsforsæt",
  "alle der har googlet sig selv",
  "alle der har lyttet til en playliste om et brud",
  "alle der har kysset nogen, de fortrød, ved en fest",
  "alle der har skrevet \"vi ses!\" uden at mene det",
  "alle der har skiftet profilbillede på Tinder i år",
  "alle der har været på tømmermænds-Netto nytårsdag",
  "alle der har drukket mere end planlagt i aften",
];

export function initKongen(rng: Rng = Math.random): KongenRound {
  return { kind: 'kongen', deck: newDeck(rng), drawn: [], kings: 0 };
}

export function kongenDone(r: KongenRound): boolean {
  return r.kings >= 4 || r.deck.length === 0;
}

/** Draws the next card. K bumps `kings`; a 4 sets a random group in `extra` (else cleared). */
export function drawKongen(r: KongenRound, rng: Rng = Math.random): KongenRound {
  if (r.deck.length === 0) return r;
  const [card, ...deck] = r.deck;
  const rank = rankOf(card);
  const next: KongenRound = {
    ...r,
    deck,
    drawn: [...r.drawn, card],
    current: card,
    kings: r.kings + (rank === 'K' ? 1 : 0),
    extra: undefined,
  };
  if (rank === '4') next.extra = GROUPS[Math.floor(rng() * GROUPS.length)];
  return next;
}

const RULES: Record<string, { title: string; text: string }> = {
  A: { title: 'Vandfald', text: 'Alle drikker – ingen stopper før den foran dig.' },
  '2': { title: 'Du', text: 'Giv 2 tår til én.' },
  '3': { title: 'Mig', text: 'Drik 3 tår selv.' },
  '4': { title: 'Gruppe', text: 'Drik, hvis du hører til gruppen.' },
  '5': { title: 'Tommelfinger', text: 'Læg tommelen på bordet – den sidste drikker.' },
  '6': { title: 'Kategori', text: 'Vælg en kategori – den, der fejler, drikker.' },
  '7': { title: 'Himlen', text: 'Peg mod himlen – den sidste drikker.' },
  '8': { title: 'Makker', text: 'Vælg en makker, der drikker med dig resten af legen.' },
  '9': { title: 'Rim', text: 'Sig et ord – alle rimer på tur. Den, der fejler, drikker.' },
  '10': { title: 'Jeg har aldrig', text: 'Hold fingrene op – drik for hver gang det passer.' },
  J: { title: 'Ny regel', text: 'Lav en regel, der gælder resten af legen.' },
  Q: { title: 'Spørgsmålsmester', text: 'Svarer nogen på dit spørgsmål, drikker de.' },
  K: { title: 'Kongens bæger', text: 'Hæld lidt af din drik i bægeret.' },
};

export function ruleFor(code: string, kings: number): { title: string; text: string } {
  const rank = rankOf(code);
  if (rank === 'K' && kings >= 4) return { title: 'Kongens bæger', text: 'Du drikker 3 tår af kongens bæger! 👑' };
  return RULES[rank] ?? { title: 'Kort', text: '' };
}
