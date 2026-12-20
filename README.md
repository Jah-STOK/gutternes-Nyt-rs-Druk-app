# Gutternes Nytår

Et drikkespil til nytårsaften, som I spiller på jeres egne telefoner. Én opretter et spil, resten deltager med en kode, og alle følger med på deres egen skærm.

Spillet ligger her: https://jah-stok.github.io/gutternes-Nyt-rs-Druk-app/

## Sådan spiller I

1. Den ene trykker **Opret spil** og får en kode på 4 bogstaver.
2. De andre åbner siden og trykker **Deltag** og skriver koden.
3. Værten styrer runden. Der kan være op til 20 spillere.
4. Imposterrunde: alle får samme ord, undtagen imposteren, der kun får kategorien. Find ud af hvem.

Hvis en anden overtager som vært, skal vedkommende have åbnet Vores kort med kodeordet, ellers kommer jeres egne kort ikke med.
5. **Vores kort**: skriv jeres egne interne jokes med et fælles kodeord (mindst 10 tegn). Del kodeordet kun med vennerne.

Mistede du forbindelsen, eller låste telefonen? Åbn siden igen, så kommer du tilbage i samme spil.

## Før nytårsaften

Spillet bruger en gratis Supabase-database, som bliver sat på pause efter 1 uges inaktivitet.

- Et par dage før nytårsaften: åbn [supabase.com/dashboard](https://supabase.com/dashboard) og tryk **Restore** på projektet.
- Test det med 2 telefoner, så I ved, at det virker.

## Udvikling

```bash
npm install
npm run dev     # lokal udvikling
npm test        # kør tests
npm run build   # byg til dist/
```

Siden deployes automatisk til GitHub Pages ved push til `main` (se `.github/workflows/deploy.yml`).
