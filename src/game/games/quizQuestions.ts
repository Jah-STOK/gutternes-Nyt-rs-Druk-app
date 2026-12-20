export interface QuizQ {
  q: string;
  options: [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
  /** Cheeky one-liner shown when the answer is revealed. */
  quip: string;
}

/** [spørgsmål, rigtigt svar, tre forkerte, quip]. quip = frækt one-liner-kommentar ved afsløring. Kun veletablerede fakta – ingen tal fra statistikker. */
const RAW: [string, string, string, string, string, string][] = [
  ['Hvor mange slag lyder fra Rådhusuret ved midnat nytårsaften?', '12', '10', '24', '6', "Tolv slag – præcis så mange gange, som du siger \"nu tager jeg bare en sidste\" i aften."],
  ['Hvilken dato er nytårsaften?', '31. december', '1. januar', '24. december', '30. november', "31. december: dagen, hvor Danmark kollektivt beslutter, at kreditkortet er en hobby."],
  ['Hvilken dato er nytårsdag?', '1. januar', '31. december', '6. januar', '2. januar', "1. januar: dagen, hvor hele landet ligner et dårligt \"efter\"-billede."],
  ['Hvornår holder kongen traditionelt sin nytårstale nytårsaften?', 'Kl. 18', 'Kl. 12', 'Kl. 23.59', 'Kl. 21', "Kl. 18 – årets eneste indslag, hvor hele Danmark er enige om at tie stille."],
  ['Hvad er en kransekage traditionelt lavet af?', 'Marcipan (mandler og sukker)', 'Kartofler', 'Rugbrød', 'Chokolade og nødder', "Marcipan. Ja, kransekage er bare sukkerchok med tårnambitioner."],
  ['Hvordan er en kransekage typisk formet?', 'Stablede ringe i et tårn', 'En firkantet kage', 'En lang pølse', 'En kugle', "Et tårn. Ligesom dit nytårsforsæt – flot, indtil nogen rører ved det."],
  ['Hvad gør mange danskere ved midnat for at "hoppe ind i det nye år"?', 'Hopper ned fra en stol eller sofa', 'Hopper i havet', 'Hopper op på bordet', 'Hopper over et bål', "Man hopper ind i det nye år. Det er den mest fysiske motion, vi får i januar."],
  ['Hvilken by ligger Rådhuspladsen i?', 'København', 'Aarhus', 'Odense', 'Aalborg', "Rådhuspladsen: Danmarks eneste sted, hvor tusinder af fulde mennesker stadig er ret høflige."],
  ['Hvad er et nytårsforsæt?', 'Et løfte om at ændre noget i det nye år', 'En nytårsraket', 'En speciel nytårsret', 'En tale til kongen', "Et løfte, du giver dig selv – og bryder den 2. januar. Klassikeren."],
  ['Hvilken drik drikker mange til at skåle for det nye år?', 'Champagne eller mousserende vin', 'Kakao', 'Mælk', 'Te', "Champagne. Eller prosecco, hvis kontoen har haft et skidt år."],
  ['Hvilket land er champagne oprindeligt fra?', 'Frankrig', 'Spanien', 'Danmark', 'Italien', "Frankrig. Og nej, din prosecco tæller ikke, uanset hvor festligt du udtaler det."],
  ['Hvad gør man traditionelt med en nytårsraket?', 'Skyder den op i luften', 'Spiser den', 'Graver den ned', 'Hænger den på væggen', "Op i luften. Ikke i ansigtet, ikke i bukserne, ikke i naboens carport."],
  ['I hvilket land opfandt man krudtet, som fyrværkeri bygger på?', 'Kina', 'Danmark', 'Brasilien', 'Canada', "Kina. Opfindelsen, der gør voksne til børn med lighter og fuld selvtillid."],
  ['I Spanien spiser mange 12 af hvilken frugt ved midnat?', 'Vindruer', 'Æbler', 'Appelsiner', 'Jordbær', "Vindruer. Spanierne spiser dem som tradition – danskerne drikker dem som lørdagsprogram."],
  ['Hvilken storby er kendt for sin "ball drop" på Times Square nytårsaften?', 'New York', 'London', 'Paris', 'Sydney', "New York. Ligesom Herning, men med flere lysreklamer og færre Jensens."],
  ['Hvad hedder nytårsaften i Skotland?', 'Hogmanay', 'Halloween', 'Midsommer', 'Nytårskur', "Hogmanay. Skotterne har et navn for det, vi bare kalder \"en sen aften\"."],
  ['Hvem skrev teksten til sangen "Auld Lang Syne"?', 'Den skotske digter Robert Burns', 'H.C. Andersen', 'Shakespeare', 'Mozart', "Burns. Han skrev den – og ingen kan synge den, uden at det ender i tårer og tøven."],
  ['Hvad hedder nytårsaften på engelsk?', "New Year's Eve", 'Midnight Day', 'Christmas Night', 'Year Ending', "Hvis du gættede forkert her, kan vi ikke redde dig – og det er ikke en gratis drink."],
  ['Hvem er måneden januar opkaldt efter?', 'Den romerske gud Janus', 'Kong Jan', 'Den græske gud Zeus', 'Kejser Augustus', "Janus – ham med de to ansigter. Som dig kl. 23 versus kl. 03."],
  ['Hvilken slags kalender bruger vi i Danmark i dag?', 'Den gregorianske kalender', 'Den kinesiske kalender', 'Den islamiske kalender', 'Den mayanske kalender', "Den gregorianske – også kendt som kalenderen, der har skylden for din januar-sparekonto."],
  ['Hvad er en typisk nytårsret i mange danske hjem?', 'Kogt torsk med sennepssovs', 'Pizza med ananas', 'Sushi', 'Pandekager', "Torsk med sennepssovs. Den eneste ret, hvor selv tømmermænd tager afstand."],
  ['Hvad gør nogle danskere traditionelt ved naboers og venners hoveddør nytårsaften?', 'Smadrer gamle tallerkener', 'Maler døren', 'Fjerner navneskiltet', 'Synger en vuggevise', "Tallerkener. Danmark: Det eneste land, hvor man viser kærlighed ved at ødelægge service."],
  ['Hvilken dato er Helligtrekongersdag?', '6. januar', '1. januar', '24. december', '13. januar', "6. januar. Dagen, hvor julen endelig dør, og din dårlige samvittighed lever videre."],
  ['Hvilket orkester spiller den berømte nytårskoncert 1. januar fra Wien?', 'Wienerfilharmonikerne', 'Berlinerfilharmonikerne', 'Det Kongelige Kapel', 'Beatles', "Wienerfilharmonikerne – Europas mest elegante bagstopper for din tømmermænd."],
  ['I Finland støber man traditionelt nytårsaften for at spå om fremtiden. Hvad støber man?', 'Tin', 'Guld', 'Chokolade', 'Is', "Tin. Finnerne har lavet nytårsspådomme af metal – danskerne gætter bare på lotto."],
  ['Hvilken farve tøj bærer mange brasilianere nytårsaften for lykkens skyld?', 'Hvid', 'Sort', 'Rød', 'Grøn', "Hvid. Brasilianerne tænker på lykken – danskerne tænker på en vask på 60 grader."],
  ['Hvilket område af verden fejrer typisk nytår blandt de første – blandt andet øer i Stillehavet som Kiribati?', 'Stillehavsøerne', 'Nordamerika', 'Sydamerika', 'Island', "Stillehavsøerne. De holder nytår, mens du stadig sidder og tøver over, om du skal tage et ekstra stykke kransekage."],
  ['Hvor mange gange ringer buddhistiske templer i Japan traditionelt med klokken nytårsnat?', '108 gange', '12 gange', '24 gange', '1000 gange', "108 gange. Det er næsten lige så mange gange, du har sagt \"nu går vi snart\" nytårsaften."],
  ['Hvilken by er kendt for et stort nytårsfyrværkeri over Sydney Harbour Bridge?', 'Sydney', 'Oslo', 'Berlin', 'Moskva', "Sydney. Fyrværkeri i verdensklasse – og ikke en eneste nabo, der klager."],
  ['Hvilken tradition har man i Grækenland med en kage, der gemmer en mønt?', 'Vasilopita', 'Kransekage', 'Hindbærsnitte', 'Tebirkes', "Vasilopita. Den med mønten. Din tandlæge ville også elske, hvis det var en dansk tradition."],
  ['Hvad ønsker man hinanden ved midnat nytårsaften?', 'Godt nytår!', 'Glædelig jul!', 'Tillykke med fødselsdagen!', 'God påske!', "Godt nytår! Hvis du svarede noget andet, skal vi muligvis have en samtale."],
  ['Hvad gør man typisk med en bordbombe nytårsaften?', 'Trækker i den, så den knalder', 'Spiser den', 'Plantes i haven', 'Tænder den som et stearinlys', "Man trækker i den. Det er den eneste gang i aften, nogen kommer til at trække i noget uden at fortryde det."],
];

/** Stable position of the right answer, derived from the question text (FNV-1a), so it is not a visible pattern. */
function hashPos(text: string): 0 | 1 | 2 | 3 {
  let hsh = 2166136261;
  for (let k = 0; k < text.length; k++) hsh = Math.imul(hsh ^ text.charCodeAt(k), 16777619);
  return ((hsh >>> 0) % 4) as 0 | 1 | 2 | 3;
}

export const QUIZ: QuizQ[] = RAW.map(([q, right, w1, w2, w3, quip]) => {
  const correct = hashPos(q);
  const options = [w1, w2, w3] as string[];
  options.splice(correct, 0, right);
  return { q, options: options as QuizQ['options'], correct, quip };
});
