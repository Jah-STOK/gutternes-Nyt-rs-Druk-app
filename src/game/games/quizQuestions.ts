export interface QuizQ {
  q: string;
  options: [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
}

/** [spørgsmål, rigtigt svar, tre forkerte]. Kun veletablerede fakta – ingen tal fra statistikker. */
const RAW: [string, string, string, string, string][] = [
  ['Hvor mange slag lyder fra Rådhusuret ved midnat nytårsaften?', '12', '10', '24', '6'],
  ['Hvilken dato er nytårsaften?', '31. december', '1. januar', '24. december', '30. november'],
  ['Hvilken dato er nytårsdag?', '1. januar', '31. december', '6. januar', '2. januar'],
  ['Hvornår holder kongen traditionelt sin nytårstale nytårsaften?', 'Kl. 18', 'Kl. 12', 'Kl. 23.59', 'Kl. 21'],
  ['Hvad er en kransekage traditionelt lavet af?', 'Marcipan (mandler og sukker)', 'Kartofler', 'Rugbrød', 'Chokolade og nødder'],
  ['Hvordan er en kransekage typisk formet?', 'Stablede ringe i et tårn', 'En firkantet kage', 'En lang pølse', 'En kugle'],
  ['Hvad gør mange danskere ved midnat for at "hoppe ind i det nye år"?', 'Hopper ned fra en stol eller sofa', 'Hopper i havet', 'Hopper op på bordet', 'Hopper over et bål'],
  ['Hvilken by ligger Rådhuspladsen i?', 'København', 'Aarhus', 'Odense', 'Aalborg'],
  ['Hvad er et nytårsforsæt?', 'Et løfte om at ændre noget i det nye år', 'En nytårsraket', 'En speciel nytårsret', 'En tale til kongen'],
  ['Hvilken drik drikker mange til at skåle for det nye år?', 'Champagne eller mousserende vin', 'Kakao', 'Mælk', 'Te'],
  ['Hvilket land er champagne oprindeligt fra?', 'Frankrig', 'Spanien', 'Danmark', 'Italien'],
  ['Hvad gør man traditionelt med en nytårsraket?', 'Skyder den op i luften', 'Spiser den', 'Graver den ned', 'Hænger den på væggen'],
  ['I hvilket land opfandt man krudtet, som fyrværkeri bygger på?', 'Kina', 'Danmark', 'Brasilien', 'Canada'],
  ['I Spanien spiser mange 12 af hvilken frugt ved midnat?', 'Vindruer', 'Æbler', 'Appelsiner', 'Jordbær'],
  ['Hvilken storby er kendt for sin "ball drop" på Times Square nytårsaften?', 'New York', 'London', 'Paris', 'Sydney'],
  ['Hvad hedder nytårsaften i Skotland?', 'Hogmanay', 'Halloween', 'Midsommer', 'Nytårskur'],
  ['Hvem skrev teksten til sangen "Auld Lang Syne"?', 'Den skotske digter Robert Burns', 'H.C. Andersen', 'Shakespeare', 'Mozart'],
  ['Hvad hedder nytårsaften på engelsk?', "New Year's Eve", 'Midnight Day', 'Christmas Night', 'Year Ending'],
  ['Hvem er måneden januar opkaldt efter?', 'Den romerske gud Janus', 'Kong Jan', 'Den græske gud Zeus', 'Kejser Augustus'],
  ['Hvilken slags kalender bruger vi i Danmark i dag?', 'Den gregorianske kalender', 'Den kinesiske kalender', 'Den islamiske kalender', 'Den mayanske kalender'],
  ['Hvad er en typisk nytårsret i mange danske hjem?', 'Kogt torsk med sennepssovs', 'Pizza med ananas', 'Sushi', 'Pandekager'],
  ['Hvad gør nogle danskere traditionelt ved naboers og venners hoveddør nytårsaften?', 'Smadrer gamle tallerkener', 'Maler døren', 'Fjerner navneskiltet', 'Synger en vuggevise'],
  ['Hvilken dato er Helligtrekongersdag?', '6. januar', '1. januar', '24. december', '13. januar'],
  ['Hvilket orkester spiller den berømte nytårskoncert 1. januar fra Wien?', 'Wienerfilharmonikerne', 'Berlinerfilharmonikerne', 'Det Kongelige Kapel', 'Beatles'],
  ['I Finland støber man traditionelt nytårsaften for at spå om fremtiden. Hvad støber man?', 'Tin', 'Guld', 'Chokolade', 'Is'],
  ['Hvilken farve tøj bærer mange brasilianere nytårsaften for lykkens skyld?', 'Hvid', 'Sort', 'Rød', 'Grøn'],
  ['Hvilket område af verden fejrer typisk nytår blandt de første – blandt andet øer i Stillehavet som Kiribati?', 'Stillehavsøerne', 'Nordamerika', 'Sydamerika', 'Island'],
  ['Hvor mange gange ringer buddhistiske templer i Japan traditionelt med klokken nytårsnat?', '108 gange', '12 gange', '24 gange', '1000 gange'],
  ['Hvilken by er kendt for et stort nytårsfyrværkeri over Sydney Harbour Bridge?', 'Sydney', 'Oslo', 'Berlin', 'Moskva'],
  ['Hvilken tradition har man i Grækenland med en kage, der gemmer en mønt?', 'Vasilopita', 'Kransekage', 'Hindbærsnitte', 'Tebirkes'],
  ['Hvad ønsker man hinanden ved midnat nytårsaften?', 'Godt nytår!', 'Glædelig jul!', 'Tillykke med fødselsdagen!', 'God påske!'],
  ['Hvad gør man typisk med en bordbombe nytårsaften?', 'Trækker i den, så den knalder', 'Spiser den', 'Plantes i haven', 'Tænder den som et stearinlys'],
];

export const QUIZ: QuizQ[] = RAW.map(([q, right, ...wrong], i) => {
  const correct = (i % 4) as 0 | 1 | 2 | 3;
  const options = [...wrong] as string[];
  options.splice(correct, 0, right);
  return { q, options: options as QuizQ['options'], correct };
});
