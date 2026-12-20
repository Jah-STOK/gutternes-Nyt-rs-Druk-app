# Gutternes Nytår – designsystem

Udledt med ui-ux-pro-max-skillen og tilpasset til spillets Global Constraints.

## Farver (CSS-variabler)
| Rolle | Hex |
|---|---|
| `--bg` baggrund | `#0b0b1a` |
| `--surface` kort/flader | `#1a1830` |
| `--surface-2` dæmpet | `#27273b` |
| `--fg` tekst | `#f1f0f7` |
| `--fg-muted` sekundær tekst | `#a9a8c0` (≥4.5:1 mod `--bg`) |
| `--gold` accent/CTA | `#f5c542` (tekst på guld: `#0b0b1a`) |
| `--danger` | `#ef4444` |
| Korttyper | mest `#7c3aed`, hvem `#c026d3` (label "Hvem i dette rum…?", ikon `users`), udfordring `#e11d48`, aldrig `#0d9488`, regel `#f5c542` (mørk tekst) |

## Typografi
- Overskrifter: **Fredoka** 600/700 (rund, festlig, læsbar efter et par drinks).
- Brødtekst: **Nunito** 400/700.
- Google Fonts: `https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;700&display=swap`
- Kortets tekst er 28–34px med line-height 1.3, og brødteksten er mindst 20px.

## Interaktion
- Tap-mål skal være mindst 56px høje med mindst 8px mellemrum.
- Ved tryk skal man straks kunne se det: `:active { transform: scale(.97) }` med en transition på 120ms.
- Knapper skal vise "Vent…" og være deaktiverede, mens et netværkskald kører, så ingen kommer til at trykke dobbelt.
- Fokus skal være synligt med en guld-ring på 3px via `:focus-visible`.
- Brug ingen emoji som ikoner til funktioner. Emoji er kun pynt i tekst (fx 🍻 i resultatet).
- Respektér `prefers-reduced-motion`, så fyrværkeri og animationer dæmpes eller slås fra.
- Brug safe-area: `padding: env(safe-area-inset-*)` og `viewport-fit=cover`.
- Der må ikke være vandret scroll. Spillergitteret har 2 kolonner, så 20 spillere fylder 10 rækker med lodret scroll.
- Skærmen skal holdes vågen under spillet med Wake Lock API, hvis browseren understøtter det. Det er stille fallback, hvis ikke.

## v2 – Natteleg (visuel opgradering)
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
