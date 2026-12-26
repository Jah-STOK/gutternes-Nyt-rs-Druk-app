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

## Gennemgang 23. december 2026

Ingen kort, regler eller spørgsmål er ændret.

| # | Problem | Rettelse | Test, der fanger det |
| --- | --- | --- | --- |
| 9 | Med langsomt net kunne en telefon vise "Venter på de andre…" på et nyt kort, man ikke havde trykket Klar på | Tryk og stemmer hører til den runde, de blev trykket i | `leavers.test.ts` |
| 10 | Værtens valg i Lege-menuen gik tabt, hvis kortet skiftede i samme øjeblik | Legen starter alligevel, medmindre en anden leg er begyndt | `actions.cas.test.ts`, `lege-slutning.cjs` |
| 11 | Lege-menuen lukkede sig, når et kort blev til et resultat | Den bliver åben | `menu.test.ts` |
| 12 | To sandheder og en løgn gik i stå, når fortælleren forsvandt | Svaret vises alligevel | `leavers.test.ts` |
| 13 | I Flip the cup forsvandt en landing, når spilleren forlod spillet | Landingen tæller stadig | `leavers.test.ts` |
| 14 | Forlod imposteren spillet, tabte de andre automatisk | Kun imposters, der stadig er med, tæller | `leavers.test.ts` |
| 15 | En forsinket besked kunne kortvarigt sende spillet tilbage | Ældre beskeder ignoreres | `room.test.ts` |
| 16 | "Luk" under nedtællingen skjulte også fyrværkeriet og "GODT NYTÅR" | De lukkes hver for sig | set i browser med `?now=` |

## Sikkerhedstjek 25. december 2026

Ingen kort, regler, spørgsmål eller design er ændret.

| # | Problem | Rettelse | Test, der fanger det |
| --- | --- | --- | --- |
| 17 | Den offentlige nøgle havde flere rettigheder i databasen, end spillet bruger | Kun de nødvendige er tilbage (migration 013) | `lokal/graenser.sql` |
| 18 | Man kunne gætte løs på kodeordet til "Vores kort" og oprette rum uden grænse | Grænser pr. internetforbindelse, sat så højt, at en fest på samme wifi ikke rammer dem (migration 013) | `lokal/graenser.sql` |
| 19 | Tekniske databasefejl kunne vises på skærmen | Spillerne ser "Noget gik galt, prøv igen" | `dbError.test.ts` |
| 20 | Siden måtte hente og sende data hvor som helst hen | Den må kun bruge egne filer og egen database (`vite.config.ts`, kun weblinket) | browsertestene mod den byggede side |
| 21 | 6 advarsler i udviklingsværktøjerne | Opdateret, 0 tilbage. Deploy bruger nu Node 22 | `npm audit` |

Migration 013 og 014 er kørt på databasen den 26. december og testet på weblinket (`app-4-telefoner.cjs`, `daarligt-net.cjs`, `database-spaerring.cjs`). 014 tæller alle gæt og tillader kun én ny række ad gangen.
Fjern grænserne i en nødsituation: `drop trigger rooms_rate on public.rooms; drop trigger custom_cards_rate on public.custom_cards; truncate public.rate_limits;`

## Gennemgang med fem agenter 26. december 2026

Sikkerhed, fejl og net, mobil og design, læsbarhed og tekster samt skills. Ingen kort, regler eller spørgsmål er ændret.

| # | Problem | Rettelse | Test, der fanger det |
| --- | --- | --- | --- |
| 22 | Et tryk kunne gå tabt, hvis en anden trykkede i samme øjeblik | Skærmen tegnes først om, når fingeren er løftet (højst 0,6 sekund) | `press.test.ts`, `tryk.cjs` |
| 23 | Lege-menuen hoppede til toppen, hver gang nogen trykkede | Den bliver stående | `tryk.cjs` |
| 24 | Med langsomt net ved midnat kunne nedtællingen køre to gange og uret gå op til 5 sekunder forkert | Langsomme svar må ikke stille uret, og nedtællingen starter ikke forfra | `clock.test.ts`, `tryk.cjs` |
| 25 | "Klar" viste først noget, når databasen havde svaret, og et ekstra tryk fortrød det | Det vises med det samme og kan først fortrydes efter 1,5 sekund | `leavers.test.ts`, `tryk.cjs` |
| 26 | Et nytårsforsæt blev smidt væk, hvis telefonen gik på pause bagefter | Det læses op alligevel | `leavers.test.ts` |
| 27 | Slutningen på lange kort lå bag "Klar" på små skærme | Lange tekster bruger samme størrelse som afstemningskort. Skjult på en almindelig iPhone i Safari: 17 af 262 kort før, 0 nu. På de mindste telefoner: 116 før, 19 nu (rul for at læse resten) | `tryk.cjs` |
| 28 | Et nyt kort kunne åbne halvt rullet ned | Det starter øverst | `tryk.cjs` |
| 29 | Fejlbeskeden dækkede den knap, man skulle trykke på igen | Den ligger højere oppe og kan trykkes igennem | set i browser |

Desuden: navne på spillere, der er væk, er lettere at læse, seks små tekster er rettet, felterne på forsiden har navne til skærmlæsere, og GitHubs byggejob gemmer ikke længere sin adgang, mens fremmede pakker kører.
`daarligt-net.cjs` fejlede tilfældigt, når første kort var "Del ud". Det var testen, ikke spillet.
