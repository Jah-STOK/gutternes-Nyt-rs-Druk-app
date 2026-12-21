import type { Card, GameState } from './types';

/**
 * Two opt-in decks the host switches on in the settings (both default off):
 * - "Spicy 🌶️": frank sex questions and confessions. Never graphic, never pressure to touch anyone –
 *   every udfordring can be answered or swapped for sips, and nobody outside the room is involved.
 * - "Offensiv 😈": roasts and brutal honesty about each other. Behaviour and choices only – never
 *   gender, ethnicity, religion, sexuality or disability.
 */
export const SPICY_PREFIX = 'spicy-';
export const OFFENSIVE_PREFIX = 'off-';

type Raw = [Card['type'], string][];

const SPICY: Raw = [
  ['mest', 'Hvem er mest tilbøjelig til at have prøvet en trekant – eller fantasere om en i aften?'],
  ['mest', 'Hvem er mest tilbøjelig til at have en skuffe med sexlegetøj, ingen må åbne?'],
  ['mest', 'Hvem er mest tilbøjelig til at have filmet sig selv under sex?'],
  ['mest', 'Hvem er mest tilbøjelig til at have den mest kinky fetish?'],
  ['mest', 'Hvem er mest tilbøjelig til at være så højlydt i sengen, at naboen banker på væggen?'],
  ['mest', 'Hvem er mest tilbøjelig til at have sex i et prøverum?'],
  ['mest', 'Hvem er mest tilbøjelig til at være færdig efter to minutter og kalde det "intenst"?'],
  ['mest', 'Hvem er mest tilbøjelig til at have været i seng med to fra samme vennegruppe?'],
  ['mest', 'Hvem er mest tilbøjelig til at have betalt for OnlyFans?'],
  ['mest', 'Hvem er mest tilbøjelig til at have en liste over steder, de vil have sex?'],
  ['mest', 'Hvem er mest tilbøjelig til at have faket en orgasme for at blive færdig?'],
  ['mest', 'Hvem er mest tilbøjelig til at få sex inden midnat i aften?'],
  ['mest', 'Hvem er mest tilbøjelig til at komme med i Mile High Club på næste ferie?'],
  ['hvem', 'Hvem i dette rum har haft sex flest gange på én nat?'],
  ['hvem', 'Hvem i dette rum har den vildeste pornohistorik?'],
  ['hvem', 'Hvem i dette rum har været i seng med flest – og hvem lyver mest om sit tal?'],
  ['hvem', 'Hvem i dette rum har en kinky side, ingen kender til?'],
  ['hvem', 'Hvem i dette rum har haft sex det mest offentlige sted?'],
  ['hvem', 'Hvem i dette rum har haft den korteste sex nogensinde?'],
  ['hvem', 'Hvem i dette rum ville tjene flest penge på OnlyFans?'],
  ['hvem', 'Hvem i dette rum har sendt flest nøgenbilleder?'],
  ['hvem', 'Hvem i dette rum ville sige ja til en trekant i aften?'],
  ['hvem', 'Hvem i dette rum er mest dominerende i sengen?'],
  ['aldrig', 'Jeg har aldrig haft en trekant.'],
  ['aldrig', 'Jeg har aldrig haft sex på et offentligt toilet.'],
  ['aldrig', 'Jeg har aldrig brugt sexlegetøj sammen med en anden.'],
  ['aldrig', 'Jeg har aldrig filmet mig selv under sex.'],
  ['aldrig', 'Jeg har aldrig haft sex i mine forældres seng.'],
  ['aldrig', 'Jeg har aldrig prøvet håndjern eller bind for øjnene i sengen.'],
  ['aldrig', 'Jeg har aldrig haft sex mere end fem gange på én dag.'],
  ['aldrig', 'Jeg har aldrig faket en orgasme.'],
  ['aldrig', 'Jeg har aldrig haft sex med en, jeg mødte samme aften.'],
  ['aldrig', 'Jeg har aldrig været i seng med en, der var mere end ti år ældre end mig.'],
  ['aldrig', 'Jeg har aldrig sendt et nøgenbillede.'],
  ['aldrig', 'Jeg har aldrig haft sex i et fly, et tog eller en bus.'],
  ['aldrig', 'Jeg har aldrig været i seng med en eks af en i dette rum.'],
  ['aldrig', 'Jeg har aldrig haft sex, mens andre sov i samme rum.'],
  ['aldrig', 'Jeg har aldrig fået sexlegetøj i gave.'],
  ['aldrig', 'Jeg har aldrig været taget i at onanere.'],
  ['aldrig', 'Jeg har aldrig været på stripklub.'],
  ['drikhvis', 'Drik hvis du har haft sex inden for de sidste 48 timer'],
  ['drikhvis', 'Drik hvis du har haft en trekant'],
  ['drikhvis', 'Drik hvis du har sexlegetøj derhjemme'],
  ['drikhvis', 'Drik hvis du har haft sex til en fest hjemme hos en anden'],
  ['drikhvis', 'Drik hvis du har sendt et nøgenbillede i år'],
  ['drikhvis', 'Drik hvis du har haft sex udendørs'],
  ['drikhvis', 'Drik hvis du har set porno i dag'],
  ['drikhvis', 'Drik hvis du har været i seng med en, hvis efternavn du aldrig fik'],
  ['drikhvis', 'Drik hvis du har været i seng med flere end ti'],
  ['drikhvis', 'Drik hvis du har haft sex på arbejdet'],
  ['drikhvis', 'Drik hvis du har fået en lapdance'],
  ['udfordring', '{spiller} fortæller om sin vildeste sexoplevelse på 30 sekunder. Vil du ikke? Drik 3 tår.'],
  ['udfordring', '{spiller} afslører sin yndlingsstilling. Vil du ikke? Drik 3 tår.'],
  ['udfordring', '{spiller} fortæller, hvor det mest skøre sted de har haft sex var. Vil du ikke? Drik 3 tår.'],
  ['udfordring', 'Gruppen gætter, hvor mange {spiller} har været i seng med. Er gættet mere end 3 ved siden af, drikker alle andre 2 tår. Vil {spiller} ikke sige tallet? Drik 4 tår.'],
  ['udfordring', '{spiller} læser sin seneste frække besked højt (uden navn). Vil du ikke? Drik 4 tår.'],
  ['udfordring', '{spiller} afslører sin største sexfantasi. Vil du ikke? Drik 3 tår.'],
  ['udfordring', '{spiller} og {spiller2} siger begge, hvor mange gange de har haft sex i år. Den laveste drikker 2 tår. Nægter én af jer, drikker den 4 tår.'],
  ['udfordring', '{spiller} giver sig selv en karakter fra 1 til 10 i sengen. Er gruppen uenig, drikker {spiller} 2 tår.'],
  ['udfordring', '{spiller} fortæller sin pinligste oplevelse i sengen. Vil du ikke? Drik 3 tår.'],
  ['udfordring', '{spiller} siger, hvem i rummet de helst ville tage med hjem, hvis de var nødt til at vælge. Vil du ikke? Drik 4 tår.'],
  ['regel', 'Spicy regel: Den, der siger ordet "sex", drikker 1 tår.'],
  ['regel', 'Spicy regel: Har du en kæreste, drikker du 1 tår, hver gang hun eller han bliver nævnt.'],
];

const OFFENSIVE: Raw = [
  ['mest', 'Hvem er mest tilbøjelig til at dø alene med 14 katte og en Hotmail-adresse?'],
  ['mest', 'Hvem er mest tilbøjelig til at blive skilt før 35?'],
  ['mest', 'Hvem er mest tilbøjelig til stadig at bo hos sine forældre som 40-årig?'],
  ['mest', 'Hvem er mest tilbøjelig til at være den, vennegruppen snakker om, når de ikke er der?'],
  ['mest', 'Hvem er mest tilbøjelig til at blive fyret for at være for doven?'],
  ['mest', 'Hvem er mest tilbøjelig til at have rummets laveste IQ – og største selvtillid?'],
  ['mest', 'Hvem er mest tilbøjelig til at blive droppet over en sms?'],
  ['mest', 'Hvem er mest tilbøjelig til at have en kæreste, der er alt for god til dem?'],
  ['mest', 'Hvem er mest tilbøjelig til at ende i fængsel?'],
  ['mest', 'Hvem er mest tilbøjelig til at få færre gæster til sin begravelse end til sin konfirmation?'],
  ['mest', 'Hvem er mest tilbøjelig til at være grunden til, at der findes en gruppechat uden dem?'],
  ['mest', 'Hvem er mest tilbøjelig til at gå viralt for noget dybt pinligt?'],
  ['hvem', 'Hvem i dette rum ville du aldrig låne penge til?'],
  ['hvem', 'Hvem i dette rum ville du skære fra først, hvis vennegruppen skulle være mindre?'],
  ['hvem', 'Hvem i dette rum har haft den grimmeste eks?'],
  ['hvem', 'Hvem i dette rum er mest irriterende, når de er fulde?'],
  ['hvem', 'Hvem i dette rum ville du aldrig lade passe dit barn?'],
  ['hvem', 'Hvem i dette rum har den dårligste smag i partnere?'],
  ['hvem', 'Hvem i dette rum ville dø først i en zombieapokalypse?'],
  ['hvem', 'Hvem i dette rum er i virkeligheden den mest kedelige?'],
  ['hvem', 'Hvem i dette rum bliver aldrig voksen?'],
  ['hvem', 'Hvem i dette rum er mest fake?'],
  ['hvem', 'Hvem i dette rum ville sælge sin bedste ven for 10.000 kr.?'],
  ['hvem', 'Hvem i dette rum ville have den værste personlighed uden alkohol?'],
  ['aldrig', 'Jeg har aldrig talt grimt om en i dette rum bag deres ryg.'],
  ['aldrig', 'Jeg har aldrig været lettet over, at en i dette rum ikke kunne komme.'],
  ['aldrig', 'Jeg har aldrig været sammen med nogen kun for at gøre en anden jaloux.'],
  ['aldrig', 'Jeg har aldrig stjålet fra en ven.'],
  ['aldrig', 'Jeg har aldrig løjet for at slippe for at ses med en her.'],
  ['aldrig', 'Jeg har aldrig håbet, at en vens forhold gik i stykker.'],
  ['aldrig', 'Jeg har aldrig lagt an på en vens eks.'],
  ['aldrig', 'Jeg har aldrig ladet, som om jeg ikke var hjemme, da en her ringede på.'],
  ['drikhvis', 'Drik hvis du synes, en i dette rum er overvurderet'],
  ['drikhvis', 'Drik hvis du har været utro'],
  ['drikhvis', 'Drik hvis du på et tidspunkt har blokeret en i dette rum'],
  ['drikhvis', 'Drik hvis du har læst en andens beskeder uden lov'],
  ['drikhvis', 'Drik hvis du har ladet en anden tage skylden for noget, du gjorde'],
  ['drikhvis', 'Drik hvis du har været til en begravelse med tømmermænd'],
  ['drikhvis', 'Drik hvis du har løjet til en jobsamtale'],
  ['drikhvis', 'Drik hvis du har en hemmelighed om en i dette rum'],
  ['udfordring', '{spiller} roaster {spiller2} i 20 sekunder uden nåde. Gruppen stemmer: for blødt, og {spiller} drikker 3 tår – rammer det plet, drikker {spiller2} 3 tår.'],
  ['udfordring', '{spiller} siger, hvem i rummet de ville skære fra først – og hvorfor. Vil du ikke? Drik 4 tår.'],
  ['udfordring', '{spiller} giver hver person i rummet én brutalt ærlig sætning. Nægter du, drikker du 4 tår.'],
  ['udfordring', '{spiller} rangerer de tre mest irriterende i rummet – højt. Vil du ikke? Drik 4 tår.'],
  ['udfordring', '{spiller} afslører det værste, de nogensinde har tænkt om en i rummet. Vil du ikke? Drik 4 tår.'],
  ['udfordring', '{spiller} læser sin seneste Google-søgning højt. Vil du ikke? Drik 3 tår.'],
  ['udfordring', '{spiller} siger, hvilket forhold i vennegruppen de giver kortest tid. Vil du ikke? Drik 3 tår.'],
  ['regel', 'Offensiv regel: Den, der siger "undskyld", drikker 2 tår.'],
];

const build = (prefix: string, raw: Raw): Card[] =>
  raw.map(([type, text], i) => {
    const c: Card = { id: `${prefix}${type}-${String(i + 1).padStart(2, '0')}`, type, text };
    if (type === 'regel') c.rounds = 5;
    return c;
  });

export const SPICY_CARDS: Card[] = build(SPICY_PREFIX, SPICY);
export const OFFENSIVE_CARDS: Card[] = build(OFFENSIVE_PREFIX, OFFENSIVE);
/** All opt-in cards (always part of the host's card list; filtered per draw by the room settings). */
export const EXTRA_CARDS: Card[] = [...SPICY_CARDS, ...OFFENSIVE_CARDS];

export const isSpicy = (c: Card): boolean => c.id.startsWith(SPICY_PREFIX);
export const isOffensive = (c: Card): boolean => c.id.startsWith(OFFENSIVE_PREFIX);

/** Spicy / offensive cards only take part while the host has switched them on. */
export function spicyFilter(cards: Card[], settings: GameState['settings']): Card[] {
  return cards.filter((c) => (!isSpicy(c) || !!settings?.spicy) && (!isOffensive(c) || !!settings?.offensive));
}
