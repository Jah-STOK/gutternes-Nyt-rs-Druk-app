# Gutternes Nytår

Et drikkespil til nytårsaften, som I spiller på jeres egne telefoner. Én opretter et spil, resten deltager med en kode, og alle følger med på deres egen skærm.

Spillet ligger her: https://jah-stok.github.io/gutternes-Nyt-rs-Druk-app/

## Sådan spiller I

1. Den ene trykker **Opret spil** og får en kode på 4 bogstaver.
2. De andre åbner siden og trykker **Deltag** og skriver koden.
3. Alle trykker **Klar ✓**, og så går spillet videre. Der kan være op til 20 spillere.
4. Imposterrunde: alle får samme ord, undtagen imposteren, der kun får kategorien. Find ud af hvem.

Hvis en anden overtager som vært, skal vedkommende have åbnet Vores kort med kodeordet, ellers kommer jeres egne kort ikke med.
5. **Vores kort**: skriv jeres egne interne jokes med et fælles kodeord (mindst 10 tegn). Del kodeordet kun med vennerne.

Mistede du forbindelsen, eller låste telefonen? Åbn siden igen, så kommer du tilbage i samme spil.

## Før nytårsaften

Databasen holdes vågen automatisk. Test spillet med et par rigtige telefoner; brug [tjeklisten](overdragelse/TJEKLISTE.md).

## Udvikling

```bash
npm install
npm run dev     # lokal udvikling
npm test        # kør tests
npm run build   # byg til dist/
```

Siden deployes automatisk til GitHub Pages ved push til `main` (se `.github/workflows/deploy.yml`).
