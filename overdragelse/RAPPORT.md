# Rapport: gennemgang 22. december 2026

Designet er ikke ændret. Ingen kort, regler eller spørgsmål er ændret.

## Fundet og rettet

| # | Problem | Rettelse | Test, der fanger det |
| --- | --- | --- | --- |
| 1 | Skærmen blev ikke holdt tændt, når man havde skiftet væk fra spillet og tilbage | Telefonen beder om det igen hver gang | `wakeLock.test.ts`, `daarligt-net.cjs` |
| 2 | Ét hængende kald til databasen frøs en telefon | Hvert kald opgives efter 10 sekunder | `timeout.test.ts`, `daarligt-net.cjs` |
| 3 | Siden var blank, til Google havde svaret med skrifttyper | De samme skriftfiler ligger nu i `src/fonts/` | `fonts.test.ts`, `daarligt-net.cjs` |
| 4 | Engelsk fejltekst uden net | "Ingen forbindelse – prøv igen" | `render.test.ts`, `daarligt-net.cjs` |
| 5 | Værtens hurtige tryk kunne overskrive hinanden | Hver skrivning har et løbenummer (`state.seq`), og databasen afviser gamle | `actions.write.test.ts`, `room.test.ts` |
| 6 | Ét kald med den offentlige nøgle kunne slette alle spillere | Kun én række ad gangen; triggerfunktioner kan ikke kaldes udefra (migration 012) | `database-spaerring.cjs` |
| 7 | Kortnummeret sprang efter lege | Nummeret tæller kort, ikke runder | `logic.test.ts` |
| 8 | "Byg telefon-app" blev vist som fejlet | GitHub havde ingen ledige Mac-maskiner. iPhone-tjekket køres nu i hånden, og bygget kører kun fra `main` | – |

## Bevidst ladt være

- **Databasen kan stadig læses med den offentlige nøgle**, og enkelte rækker kan ændres. En fuld lukning kræver login for hver telefon og er for risikabel før nytår. Tag den bagefter.
- **Det interne spørgsmål i git-historikken.** Brugeren skal selv bede om at få det fjernet.
- **11 advarsler i udviklingsværktøjerne** (`npm audit`). Ingen af dem er med i selve spillet.
- **Gamle testrum** ryddes efter 12 timer, næste gang nogen opretter et rum.

- **Databasen kan holde korte pauser.** 22. december kl. 16.53 var næsten alle kald langsomme (op til 9 sekunder) i ca. 15 sekunder. Spillet kom selv videre. Det skete på gratisplanen; årsagen kendes ikke.

## Fundet undervejs

Første udgave af rettelse 5 gemte kun værtens indstillinger den første gang. `app-4-telefoner.cjs` fangede det, før det kom live. Nu dækker `actions.write.test.ts` det også, og løbenummeret er påkrævet i koden.

## Lettere at bruge på telefonen (22. december)

Valgt af brugeren efter en gennemgang af alle skærme. Farver, skrifttyper og kort er ikke ændret.

1. "Klar ✓" er altid synlig, også for gæsterne på store telefoner.
2. "Start" i lobbyen er altid synlig.
3. Ved afstemning kommer navnene før de aktive regler.
4. "Deltag" kommer før "Opret spil" på forsiden, og logoet er mindre på små skærme.
5. Navne op til 9 tegn har samme størrelse.
6. "Venter på værten…" vises ikke længere, når det er ens egen tur.
7. Rundenummeret i legene er fjernet.

`knapper-synlige.cjs` fandt 176 fejl før og 0 efter.

Anden omgang (23. december), også valgt af brugeren:

1. "Del ud" er altid synlig, også når værten selv deler ud.
2. "Træk kort" i Kongens bæger er altid synlig.
3. Quizzen viser det rigtige svar og "Drikker" først.
4. Alle tre svar i To sandheder og en løgn kan ses på en iPhone i Safari.
5. Nytårsforsæt viser kun ét sæt citationstegn.

Testen fandt 22 nye fejl før og 0 efter.

## Ikke testet

Rigtige telefoner. Brug [TJEKLISTE.md](TJEKLISTE.md).

## Fjern databasespærringen (kun i nødstilfælde)

`drop function public.one_row_guard() cascade;`

## Efter gennemgangen

- **Rød eller sort** slutter nu, når alle har haft én tur (brugerens valg 23. december). "Spring over" tæller som en tur.
