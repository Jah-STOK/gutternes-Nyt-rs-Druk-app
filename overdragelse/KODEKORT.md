# Kodekort: hvor finder jeg hvad

| Vil du ændre … | Så se i |
| --- | --- |
| Kortenes tekster | `src/game/cards.ts`, `spicyCards.ts`. Vennernes egne kort ligger kun i databasen (`src/net/cards.ts`, `src/ui/ourCards.ts`) |
| Ord til Imposter | `src/game/words.ts`, reglerne i `imposter.ts` |
| Quizspørgsmål | `src/game/games/quizQuestions.ts` |
| Udsagn i Drik hvis… | `src/game/games/drikhvisContent.ts` |
| Reglerne i en leg | `src/game/games/<leg>.ts` |
| Skærmen i en leg | `src/ui/games/<leg>.ts`, samlet i `index.ts` |
| Hvem der kan spille, og hvordan en leg starter | `src/game/games/framework.ts` |
| Antal tår | `src/game/sips.ts` |
| Hvornår spillet går videre | `src/game/advance.ts` |
| Hvilken leg eller hvilket kort der kommer af sig selv | `src/game/autoplay.ts`, indstillingerne i `src/ui/games/autosettings.ts` |
| Hvad et tryk på en knap gør | `src/ui/actions.ts` (`makeActions`) |
| Lege-menuen | `src/ui/games/menu.ts` |
| Forside, lobby og slutskærm | `src/ui/start.ts`, `lobby.ts`, `ended.ts` |
| Kort- og resultatskærmen | `src/ui/game.ts`, udregninger i `viewModel.ts` |
| Nedtælling og fyrværkeri ved midnat | `src/ui/countdown.ts`, `midnight.ts`, `fireworks.ts` |
| Lyd, musik og vibration | `src/ui/sfx.ts`, `soundCues.ts`, `music.ts`, `haptics.ts` |
| Hvem der er væk | `src/game/presence.ts` |
| Trafik med databasen | `src/net/room.ts` |
| Opdateringsknappen | `src/ui/version.ts` |
| Testbord og bots | `src/testbord/` |

En leg rører typisk fire steder: reglerne, skærmen, `actions.ts` og `advance.ts`.

Et klikbart kort over alle forbindelser laves gratis med `pip install graphifyy` og `graphify update .` på en kopi af `src/`. Læg ikke resultatet i repoet.
