# Nytårs-drukspil – design

## Formål
Et eget drukspil til nytårsaften for vennegruppen. Alle spiller på deres egen telefon i samme rum. Spillet er i samme genre som Surt Show, men det er vores eget spil med eget navn og look. Det skal føles som *vores* spil, og derfor fylder interne jokes meget.

## Mål
- Man går ind med en 4-bogstavs rumkode og sit navn. Der er intet login og ingen app-installation, for det er en hjemmeside, man åbner på telefonen.
- Værten styrer rundens tempo, og alle telefoner viser det samme kort samtidig.
- Korttyper:
  - "Hvem er mest tilbøjelig til…": alle stemmer, og den med flest stemmer drikker.
  - Udfordringer til en tilfældig spiller.
  - Jeg har aldrig…
  - Regler, der gælder i X runder.
- "Vores kort": egne kort med navne og episoder blandes ind blandt standardkortene.
- Nedtælling til midnat og fælles countdown kl. 23:59.
- Mørkt tema med guld og fyrværkeri. Store knapper og tydelig tekst.
- Op til 15 spillere i ét rum. Alle skærme skal kunne vise 15 navne og knapper uden at skulle scrolle vandret.
- **Imposter-runde**: alle får det samme hemmelige ord på deres egen telefon, undtagen imposteren eller imposterne, der kun ser "Du er imposter" og kategorien.
  - Antal impostere: 3–6 spillere giver 1, 7–11 spillere giver 2, og 12–15 spillere giver 3.
  - Runden kører sådan: man siger et ord på skift, diskuterer og stemmer. Bliver alle impostere stemt ud, drikker imposterne. Ellers drikker alle andre.
  - Runden kan startes af værten med en knap og starter automatisk cirka hver 10. runde.
  - Kræver mindst 3 spillere.

## Ikke-mål
- Ingen App Store-app, ingen brugerkonti og intet betalingssystem.
- Det skal ikke kunne bruges af fremmede eller skaleres. Det er til én fest.

## Anti-mål
- Det må ikke gå i stykker eller hænge midt i festen. Hvis en telefon mister forbindelsen eller låser skærmen, skal den kunne komme ind igen med samme navn.
- Det må ikke være svært at bruge efter et par drinks.

## Tilgange
1. **Webapp + Supabase Realtime (valgt).** Statisk side, der hostes gratis. Supabase holder rum, spillere og stemmer og sender ændringer live til alle telefoner. Det kræver ingen egen server.
2. Egen Node-server med WebSockets. Den giver fuld kontrol, men kræver en server, der kører hele aftenen, og dermed mere at gå galt.
3. Én telefon, der går på omgang. Det er simpelt, men opfylder ikke ønsket om, at alle har deres egen telefon.

## Beslutninger
- Hosting: GitHub Pages (kræver, at repoet er offentligt) eller Netlify. Afventer brugerens valg.
- De interne jokes ligger i databasen og ikke i koden, så de ikke bliver offentlige, selvom repoet er det.

## Overladt til bygherren
Valg af framework og byggeværktøj, kortenes præcise tekster og animationer.
