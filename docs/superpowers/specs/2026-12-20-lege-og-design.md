# Gutternes Nytår v2 – minispil og nyt design

Godkendt af brugeren den 20.12. Bullseye er fjernet efter brugerens ønske.

## Formål
Spillet skal have mere variation og flere nytårslege. Appen skal også være meget pænere. Den bruges stadig af op til 15 venner på hver deres telefon i samme rum nytårsaften.

## Minispil
Værten får en "Lege"-knap ved siden af "Næste kort". Den åbner en menu, og alle telefoner skifter med. Derudover starter en tilfældig leg automatisk cirka hver 7. runde. Imposter-runden starter stadig hver 10. runde, og hvis begge rammer samme runde, vinder imposter.

1. **Vandfald:** Appen vælger en startspiller og en retning (med eller mod uret) og viser reglen stort. Den, der starter, begynder at drikke. Man må først stoppe, når personen før en har stoppet.
2. **Kongens bæger:** Værten trækker et spillekort fra et blandet sæt på 52 kort, og alle ser samme kort med reglen for værdien.
   - Es = vandfald.
   - 2 = du (vælg én, der drikker).
   - 3 = mig.
   - 4 = alle piger/drenge, omskrevet kønsneutralt til "alle med lyst hår", "alle i sort tøj" eller lignende tilfældigt.
   - 5 = tommelfinger.
   - 6 = kategori.
   - 7 = himlen.
   - 8 = makker.
   - 9 = rim.
   - 10 = jeg har aldrig.
   - Knægt = ny regel.
   - Dronning = spørgsmålsmester.
   - Konge = hæld i bægeret. Den fjerde konge drikker bægeret.
   - Appen tæller konger. Legen slutter, når værten trykker "Tilbage til kort", eller ved den fjerde konge.
3. **Rød eller sort / Høj eller lav:** Appen vælger en spiller.
   - Den spiller gætter på sin telefon: først rød/sort, derefter højere/lavere end det forrige kort.
   - Alle ser kortet blive vendt.
   - Forkert svar giver 2 tåre, og rigtigt svar lader spilleren give 2 tåre ud.
4. **Sandhed eller konsekvens:** Appen vælger en spiller, og spilleren vælger "Sandhed" eller "Konsekvens" på sin telefon. Alle ser opgaven. Mindst 30 af hver slags skal være på dansk og egnede til en fest.
5. **Nytårsforsæt:** Alle skriver anonymt et nytårsforsæt på deres telefon.
   - Værten viser dem ét ad gangen.
   - Alle gætter, hvis forsæt det er, ved at stemme på et navn.
   - Den, der skrev det, drikker én tår per person, der gættede rigtigt. Gættede ingen rigtigt, drikker alle, der gættede forkert.
6. **Nytårsquiz:** Spørgsmål om nytårstraditioner og Danmark med 4 svarmuligheder. Alle svarer på deres telefon. Forkert svar betyder, at man drikker, og alle rigtige får en skål. Der skal være mindst 30 spørgsmål.

## Mere indhold
Mindst 100 nye nytårsrelaterede kort fordelt på de fire typer, så der er over 200 i alt.

## Nyt design
- Dyb blå-lilla nat-gradient med glødende guld.
- Kort med glas-effekt og 3D-flip, når et nyt kort vises.
- Konfetti ved resultater.
- Inline SVG-ikoner i stedet for emoji i knapper og menuer.
- Farvede navne-chips med initialer i lobbyen og afstemningen.
- Tydeligt hierarki: hvem der er vært, hvad man skal gøre nu, og hvem der drikker.
- `prefers-reduced-motion` respekteres.
- Krav fra v1 gælder stadig: tap-mål på mindst 56px, brødtekst på mindst 20px, ingen vandret scroll ved 15 spillere og safe-area.

## Uændret
Rum, kode, op til 15 spillere, Vores kort, imposter, nedtælling og værtsskifte virker som før. Værtens telefon er stadig den eneste, der skriver spillets tilstand. Spillerne skriver kun deres egne svar og stemmer.

## Tilgang
Legene udvider den eksisterende tilstandsmaskine med `phase: 'game'` og `game: GameRound` (union per leg). Fritekst- og valgsvar gemmes i en ny tabel `answers`, og den eksisterende `votes` bruges til at stemme på en person. Alternativet med en separat app eller separat rum per leg blev fravalgt, fordi det splitter gruppen.
