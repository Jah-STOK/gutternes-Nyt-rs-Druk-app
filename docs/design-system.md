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
| Korttyper | mest `#7c3aed`, udfordring `#e11d48`, aldrig `#0d9488`, regel `#f5c542` (mørk tekst) |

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
- Der må ikke være vandret scroll. Spillergitteret har 2 kolonner, så 15 spillere fylder 8 rækker med lodret scroll.
- Skærmen skal holdes vågen under spillet med Wake Lock API, hvis browseren understøtter det. Det er stille fallback, hvis ikke.
