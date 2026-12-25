# Test mod en lokal kopi

Med den lokale kopi rører testene aldrig den rigtige database. Den består af Postgres med de rigtige migrationer og en lille efterligning af Supabase.

```bash
bash overdragelse/test/lokal/start.sh                                             # én gang pr. maskine
NODE_PATH=/tmp/rig/node_modules node overdragelse/test/lokal/server.cjs &          # port 8443
npx vite --port 5183 --strictPort &
NODE_OPTIONS="--require $PWD/overdragelse/test/lokal/pre.cjs" node overdragelse/test/app-4-telefoner.cjs
```

- `pre.cjs` sender al databasetrafik til kopien. Svarer kopien ikke, stopper testen med "STOP", før noget når den rigtige database. **Uden `pre.cjs` bruger testene den rigtige database.**
- `kaos.cjs [sekunder]` spiller med 6 telefoner, mens de genindlæses og ryger ud. Den melder, hvis en skærm står stille i 25 sekunder. "Du var væk for længe" er ventet her.
- Langsomt net: `PORT=8444 LAT=200 RESPLAG=700` foran serveren og `RIG_PORT=8444` foran testen.
- `database-spaerring.cjs` er ikke prøvet mod kopien.
- `graenser.sql` prøver rettighederne og grænserne fra migration 013. Kommandoen står øverst i filen.
