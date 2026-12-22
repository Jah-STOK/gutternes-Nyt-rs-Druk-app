# Gutternes Nytår – regler for arbejdet

Læs `overdragelse/OVERDRAGELSE.md` før du ændrer noget: status, opbygning, test og kendte problemer står dér.

- Svar på dansk, kort og uden fagsprog. Brugeren er grafiker, ikke programmør.
- Dette repo er OFFENTLIGT. Interne jokes, vennernes historier, kodeordet til "Vores kort" og personlige oplysninger må aldrig ind i kode, tests, eksempeltekster, dokumenter eller commits. De hører kun til i databasen.
- Nye kort og spørgsmål vises til brugeren til godkendelse, før de lægges ind.
- Læg live (push til `main`), når testene er bestået: `npx tsc --noEmit`, `npm test` og browsertesten i `overdragelse/test/`. Test på weblinket bagefter.
- Weblinket må aldrig gå i stykker: https://jah-stok.github.io/gutternes-Nyt-rs-Druk-app/
- Ingen pull requests, medmindre brugeren beder om det.
- Originalt design. Kopiér ikke Surt Show.
- Indhold: ingen skældsord, intet om beskyttede grupper, intet pres til seksuelle eller fysiske handlinger (altid "eller drik"), ingen udenforstående personer.
- Kun den offentlige Supabase-nøgle (publishable) må stå i koden.
