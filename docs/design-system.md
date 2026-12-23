# Gutternes Nytår – designsystem

Udledt med ui-ux-pro-max-skillen og tilpasset til spillets Global Constraints.

## Farver (CSS-variabler) – se "v3 – Pop-show" nedenfor
Tabellen fra v1/v2 er erstattet. Kilden er `:root` i `src/styles.css`; kontrasten testes i `src/ui/palette.test.ts`.

## Typografi
- Overskrifter: **Fredoka** 600/700 (rund, festlig, læsbar efter et par drinks).
- Brødtekst: **Nunito** 400/700.
- Google Fonts: `https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;700&display=swap`
- Kortets tekst er 28–34px med line-height 1.3, og brødteksten er mindst 20px.

## Interaktion
- Tap-mål skal være mindst 56px høje med mindst 8px mellemrum.
- Ved tryk skal man straks kunne se det: knapperne er "buzzere" – `:active` flytter knappen 4px ned og krymper skyggen, 90ms (se v3).
- Knapper skal vise "Vent…" og være deaktiverede, mens et netværkskald kører, så ingen kommer til at trykke dobbelt.
- Fokus skal være synligt: 3px guld-ring med ink-ring indeni (på kort: ink-ring + hvid ring) via `:focus-visible`.
- Brug ingen emoji som ikoner til funktioner. Emoji er kun pynt i tekst (fx 🍻 i resultatet).
- Respektér `prefers-reduced-motion`, så fyrværkeri og animationer dæmpes eller slås fra.
- Brug safe-area: `padding: env(safe-area-inset-*)` og `viewport-fit=cover`.
- Der må ikke være vandret scroll. Spillergitteret har 2 kolonner, så 20 spillere fylder 10 rækker med lodret scroll.
- Skærmen skal holdes vågen under spillet med Wake Lock API, hvis browseren understøtter det. Det er stille fallback, hvis ikke.

## v3 – Pop-show (nuværende look)
Original festlig tv-quiz-stemning (ikke kopieret fra noget show): solide, lyse farveblokke med mørk "ink"-tekst, tykke outlines og hårde skygger.

### Tokens (`:root` i `src/styles.css`)
| Token | Værdi |
|---|---|
| `--ink` / `--bg` | `#120a2e` (outline, tekst på lyse blokke, baggrund) |
| Scene | gradient `#120a2e → #1c0c42 → #2b0b4f` + stjerneprikker + langsomt roterende `repeating-conic-gradient`-stråler (`body::before`, 60s, fra ved reduced motion) |
| `--gold` | `#ffd23f` (primærknap, valgte chips, tal) |
| `--pink` / `--teal` | `#ff5da2` / `#3ddbd9` (accenter, nedtællingspille, rumtag) |
| `--fg-muted` | `#d8d2f5` (≥4.5:1 mod hele scenen, testet) |
| Radier | kort 24px, kontroller 18px, chips 999px |
| Outline / skygge | `3px solid --ink`; kort `6px 6px 0 --ink` + glød i kortets farve |

### Kortfarver (`--c-<navn>` baggrund, `--f-<navn>` tekst – alle par testes)
mest `#ffd23f`, hvem `#ff72b1`, udfordring `#ff8040`, aldrig `#3ddbd9`, regel `#b8f25c`, imposter `#b58af2`, vandfald `#4cc9f0`, konsekvens `#ff8040`, kongen `#ffd23f`, forsæt `#b8f25c`, tosandheder `#ff9f1c`, flipcup `#ffb703`, drikhvis `#2ec4b6` – alle med ink-tekst (≥7:1). Hvid tekst: spiller `#7b2cbf`, hvemvar `#0077b6`, sandhed `#d90368`, rødsort `#d90429`, quiz `#4361ee`, wrong `#d90429` (≥4.5:1). Bemærk: brief-farverne `#F72585`, `#EF233C` og `#9B5DE5` bestod ikke kontrasttesten og er justeret.

### Komponenter
- **Knapper**: primær = guldblok, ink-tekst, 3px outline, `0 5px 0` hård skygge; `:active` → `translateY(4px)` + `0 1px` skygge (90ms). `.ghost` = hvid 10 % med 2px hvid 35 % kant. Min. 56px (også host-bar). `navigator.vibrate(12)` på alle knaptryk via `initHaptics()` (`src/ui/haptics.ts`).
- **Pop-kort** (`.card`): solid farveblok, ink-outline, hård skygge, tilt ±1,5° skiftevis pr. runde (`tilt-l/tilt-r`, CSS `rotate`), retter sig ind ved flip-in. Typen er et klistermærke (`.card-type`, hvid pille, −4°) der overlapper kortets kant. Stemmekort er `.compact` (mindre tekst) så første række stemmechips ses uden scroll.
- **Chips**: avatar med 2px ink-ring; valgt = guldblok + outline + check-badge (`.chip-check`); navne brydes over op til 2 linjer (lange navne 16px). Pop-in 40ms pr. chip (max 400ms) kun første gang en chip ses (`popDelays`).
- **Tekst-feedback**: efter afstemning vises "Du stemte på {navn} ✓ – tryk for at ændre" (`aria-live`). Uafgjort (≥4 tabere): "Uafgjort – k spillere drikker".
- **Tal & overskrifter**: Fredoka 700; rumkode, vinder-tekst og nedtælling har ink-outline (`-webkit-text-stroke` + `paint-order`) og hård pink skygge.
- **Nedtællingspille** (`.ny-strip`): ligger i flowet øverst (overlapper aldrig), "⏳ 11 dage 09:11:28 til 2027" (dage kun >24t).
- **Host-bar** (`.host-bar`): sticky nederst med primær handling + "Lege"/"Tilbage til kort"/"Imposter"; ligger efter indholdet i flowet, og på skærme ≤700px høje er den `static`, så den aldrig skjuler knapper (fx 1/2/3 hos To-sandheder-fortælleren). `.screen:has(.host-bar)` fjerner bundpadding. Undtagelse: i lobbyen er den altid sticky, så "Start" kan ses.
- **Klar-knappen** (`.ready-dock` i `ready.ts`): altid synlig nederst på skærmen, for alle spillere og alle skærmhøjder, indtil man ruller ned til dens plads. Teksten bagved toner ud. På skærme ≤780px høje svæver kun "Klar ✓" hos værten; resten af værtens knapper ligger under indholdet.
- **Samme svævende plads** (`floating()` i `ready.ts`) bruges til "Del ud" og "Træk kort".
- **Quiz, svar vist**: rigtigt svar → "Drikker" → sjov kommentar → de forkerte svar.
- **To sandheder og en løgn** er tættere på skærme ≤780px, så alle tre svar kan ses.
- **Afstemning**: navnene kommer før de aktive regler. **Forsiden**: "Deltag" er den gule knap, "Opret spil" er `.ghost`. **Legene** viser intet rundenummer.
- **Navne i chips**: 17px, kun navne over 9 tegn er 15px.
- **Drik hvis…** (`src/ui/games/drikhvis.ts/.css`): `.card--drikhvis` (teal), sticker "DRIK HVIS…", påstanden stor (30–40px) uden prefix, tæller "3/10" øverst til højre, lille linje "Passer det på dig? Tag 1 tår – med det samme.". Tidslinjen `.dh-bar` er en `scaleX`-animation på 6s med negativ `animation-delay` = tid brugt siden `startedAt`, så alle telefoner viser samme position; pause = `animation-play-state: paused`. Skjules under `prefers-reduced-motion` (tæller + auto-skift virker stadig). Host-bar: Næste / Pause↔Fortsæt, "Stop leg"; værtens klient driver auto-skiftet (hvert skriv bumper `round`, så en forsinket auto-skift droppes af guardedWrite).
- **Drikkeniveau** (`settings.level`: hygge/normal/doed, `src/game/sips.ts`): segmenteret valg øverst i værtens indstillingspanel (`.auto-seg--3`). `scaleSips(n, level)` = hygge ×½ rundet op (min 1), normal ×1, dødsdruk ×2, aldrig over 10; 10 vises som "BUNDER (10 tår)". Statiske kortekster omskrives ved visning (`/(\d+) tår/`, kun indbyggede kort; `drikhvis`-linjer og egne kort urørt). Ikke-vært ser niveauet i oneliner-opsummeringen; ved dødsdruk vises pillen `.level-pill` ("🔥 Dødsdruk", hvid på `--c-wrong`) under/ved siden af rumkoden.
- **Spiller-kort** (`src/ui/games/spiller.ts`, `cardtypes.css`): `.card--spiller` (lilla `#7b2cbf`, hvid tekst), "Navn drikker" + tallet stort i guld med ink-kontur. Spiller + tår vælges ved træk og gemmes i `current.spiller` (ens på alle telefoner). 10 tår = `.bunder`: rødt stribet kort, NAVN – BUNDER!, konfetti, let pulsering (slået fra ved reduced-motion). Samme spiller får ikke ny bunder inden 10 kort (`lastBunder`).
- **Hvem var det?** (`src/ui/games/hvemvar.ts`, `card--hvemvar`, blå `#0077b6`, hvid tekst): alle skriver et navn (input + Send ≥56px, "Sendt ✓"), værten ser "X/N har svaret" + "Vis svar". Afsløring låser svarene i `current.answers`, viser rigtigt svar (`Kasper (KP / Kaptajn Kaos)`), en række pr. spiller med ✓/✗ og de, der drikker 2 tår (skaleret). Kun fra "Vores kort" (`Spørgsmål || svar1 | svar2`); matcher: normaliseret, 1–2 tastefejl (`src/game/hvemvar.ts`).
- **Konfetti** ligger bag UI-laget (`#app` z-index 1, canvas z-index 0, `pointer-events:none`) og stoppes straks når menu/Lege-ark åbnes eller fasen skifter (`stopConfetti`).
- **Bevægelse**: flip-in, chip-pop, verdict-pop (1→1.04→1), logo-svæv 4s, scene-stråler. Alt slås fra under `prefers-reduced-motion`.
- **Safe areas**, ingen vandret scroll, brødtekst ≥20px, tap ≥56px (undtagen enkelte 44–48px segmenter), ≥420px: lidt større korttekst og avatarer.

### Logo og ikoner
Godkendt logo: `docs/brand/logo-kilde.html` (preview `logo-godkendt.png`). I appen: `logo({size:'lg'|'sm'})` i `src/ui/logo.ts` (createElementNS, unikke gradient-id'er) – start (stor, svæver), lobby og menu (lille). Statiske filer i `public/` genereres med `node docs/brand/build-assets.mjs` (Playwright): `logo.svg`, `favicon.svg`, `icon-192/512.png`, `apple-touch-icon.png` (180, uden transparente hjørner), `og.png` (1200×630). `manifest.webmanifest` (standalone, `#120a2e`), og:-meta og `theme-color #120a2e` i `index.html`. Obs: `logo.svg`/`favicon.svg` bruger tekst i Fredoka (importeres fra Google Fonts); PNG'erne er uafhængige af fonten.

## v2 – Natteleg (historisk; værdier nedenfor er afløst af v3)
### Tokens
| Token | Værdi |
|---|---|
| Baggrund | gradient `#0b0b1a → #1b1240 → #2a0f3d` (170°) + statisk stjernehimmel af `radial-gradient` (ingen billeder) |
| `--bg-2` / `--bg-3` | `#1b1240` / `#2a0f3d` |
| `--glass` | `rgba(255,255,255,.06)`, kant `--glass-border: rgba(255,255,255,.12)`, `backdrop-filter: blur(12px)` kun på kort og ark (ikke chips/ghost-knapper, af hensyn til ydelse); solid fallback `--glass-solid: #1d1a38` via `@supports not` |
| Guld | `#f5c542` → `--gold-2 #e8a317`; glød `rgba(245,197,66,.3–.5)` |
| Radier | kort 24px (`--r-card`), kontroller 16px (`--r-ctl`), chips 999px |
| Skygge | `--shadow-card` (indre highlight + 2 lag drop shadow) + farvet glød i korttypens farve |

### Komponenter
- **Knapper**: primær = guld-gradient, mørk tekst, glød; `.ghost` = glas. Ikon + label (`gap: 10px`), `:active scale(.97)` 120ms.
- **Kort** (`.card`): glas med farvet top-gradient i korttypens farve (mest/udfordring/aldrig/regel), type-ikon + label, tekst Fredoka 28–34px/600, `text-wrap: balance`. `.flip` (rotateY 90°→0, 420ms) sættes kun når `runde:kort-id` ændres. Slås fra ved `prefers-reduced-motion`.
- **Spillerchip** (`playerChip` i `src/ui/chips.ts`): farvet cirkel med initialer (`playerColor`, hsl 62 % / lysstyrke 26 % → hvid tekst ≥4.5:1 for alle nuancer, testet i chips.test.ts), navn; vært = krone-ikon; `me` = guld-ring; `selected` = guld-fyld. Er en `<button class="chip pbtn">` med `onClick`, ellers `<div class="chip">`. 2 kolonner; 20 spillere passer på 360px uden vandret scroll.
- **Ikoner** (`src/ui/icons.ts`): `icon(name, size)` – inline SVG, stroke, `currentColor`. Navne: menu, crown, users, play, next, dice, cards, vote, eye, logout, back, trash, plus, sparkles, glass, mask.
- **Konfetti** (`src/ui/confetti.ts`): `confettiBurst({count})` – canvas-overlay, fjernes efter ~2,5s, no-op ved reduced motion. Bruges på resultatskærmen (én gang pr. resultat).
- **Resultat**: tabere som chips + stor `.verdict` ("… drikker! 🍻") i guld med glød.

### Task 8 – hvem, To sandheder og en løgn, regler
- **Hvem i dette rum…?** (`card--hvem`, `--c-hvem: #c026d3`, ikon `users`): stemmekort som `mest` (helper `isVoteCard`). Hvid tekst på glaskortets mørke bund ≥4.5:1.
- **To sandheder og en løgn** (`card--tosandheder`, `#ea580c`, ikon `mask`): tre store `.quiz-opt.tos-opt`-knapper (≥64px, 22px tekst); fortællerens valg vises kun på fortællerens egen telefon. Værtsknapper (Afslør / Spring over / Næste fortæller) ligger i den sticky `.host-bar`.
- **Regler**: max 2 aktive, hver med "x kort tilbage"/"sidste kort"; værten har en 44px "Ophæv"-knap; "Regel ophævet: …" vises på det kort, hvor en regel udløb.

## Klar ✓ og Afslut spillet

- **Klar ✓** (`src/ui/ready.ts`, `src/game/advance.ts`): alle skærme hvor værten før alene trykkede "Næste kort"/"Videre" (almindelige kort, resultater, imposter-ord/-resultat, sandhed/konsekvens færdig, quiz/forsæt/to-sandheder-skift) har en stor "Klar ✓"-knap til ALLE (≥64px). Efter tryk: grøn `.ready-btn.on` "Venter på de andre… / tryk for at fortryde" (kan fortrydes). Over knappen: "Klar: 4/7" og pille-avatarer (`.ready-who`) for dem der mangler. Kun tilstedeværende (`eligible`) tæller; væk-spillere blokerer aldrig. Rækker i tabellen `ready` er pr. runde, så de nulstilles af sig selv (imposter-intro bumper runden ved "Afstemning").
- Værtens klient går selv videre (`guardedWrite`, compare-and-set på runde+fase) når alle er klar. Værtens reserveknap (`.force-btn`, ghost ≥56px): "Gå videre nu" – spørger "Ikke alle er klar endnu – gå videre alligevel?" de første 15 s, derefter uden spørgsmål.
- **Auto-visning**: svar-skærme (hvem var det, quiz, to sandheder, forsæt skriv/gæt, stemmekort, imposter-afstemning) afslører selv, når alle tilstedeværende har svaret/stemt; værtens knap er nu den lille "Vis nu"/"Afslør nu"/"Gæt nu" (samme 15 s-regel). Flip the cup og Drik hvis uændret.
- **Afslut spillet for alle**: værtens menu (`.end-btn`, rødlig ghost) → confirm "Spillet slettes for alle – sikker?" → fase `ended` → 3 s senere RPC `end_room` (kun værten, migration 009; cascade fjerner spillere/stemmer/svar/klar). Alle telefoner (og et forsvundet rum) viser slutskærmen (`src/ui/ended.ts`, lilla kort): "Spillet er slut – tak for i aften 🎆" + "Til forsiden"; rumkode og `gn_closed_room` ryddes. Navn og "Vores kort"-kodeord ligger i localStorage og beholdes (enhedsindstillinger).
- Demo: `?demo=klar` (vært, 4/7), `&me=p3` / `&s=on` (efter tryk), `?demo=ended`.

## Del ud-kort (`giv`)
- Kort `card--giv` (`--c-giv #00798c`, hvid tekst ≥4.5:1, testet), sticker "DEL UD". Spiller + antal (2–6, skaleret af drikkeniveau, max 10) trækkes ved træk og gemmes i `current.giv` (`src/game/logic.ts`, `src/game/giv.ts`); 50 kort, samme vægt som spiller, max-2-ens-i-træk gælder. Kræver ≥2 spillere.
- Den valgte ser "Du må dele N tår ud!", en `.giv-row` pr. anden spiller med − / + (52px), tæller "k tilbage" (guld, grøn ved 0) og "Del ud" (aktiv først ved 0 tilbage; flere tår til én er tilladt, ikke til sig selv). Svaret er en `answers`-række `kort-id:antal,…` (8-tegns id-præfiks, ≪200 tegn); værtens klient validerer (`parseSplit`) og låser resultatet i `current.giv.split`. Andre ser "{Navn} deler N tår ud…"; bagefter "Søren 2 tår · …" som liste på alle (`.giv-result`) og derefter Klar ✓-flowet.
- Værtens reserve: "Del tilfældigt" (confirm de første 45 s, ingen confirm hvis den valgte er væk).
- Demo: `?demo=giv` (den valgte), `giv-wait`, `giv-host`, `giv-done`.

## Tilstedeværelse (væk / værten væk)

- **Væk-chip** (`.chip.away`): spiller ikke set i 60 s → indhold dæmpet (opacity .45) + lille mørk pille "væk" øverst til højre (`.chip-away`, samme placering som check-badge). Tilbage i fuld styrke når spilleren vender tilbage.
- **Værten er væk** (`.host-gone`, `hostGoneBanner` i `game.ts`): guld-bjælke under rum-headeren for alle andre end værten, med "Bliv vært". Vises kun når værtens række mangler eller værten ikke er set i 30 s – ellers ingen "Bliv vært"-knap.
- Logik i `src/game/presence.ts`: "nu" = serverur (offset fra `touch_player`), 25 s nåde efter indlæsning/vågning, og "Værten er væk" først efter 10 s uafbrudt. Væk-spillere udelades fra nye udvælgelser/tællere via `eligible()`. Ryddes efter 10 min af værten (`prune_players`, migration 007). Rumkoden ligger i sessionStorage; `pagehide` (ikke bfcache) kalder `mark_closing` (migration 008); rækken ryddes af værten efter 20 s hvis intet hjerteslag nulstiller den (reload).
- Demo: `?demo=away`.

