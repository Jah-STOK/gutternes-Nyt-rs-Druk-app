# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Gemini CLI reads this file too (its settings list `CLAUDE.md` as a context file), so these rules apply to both agents.

## What this is

"Gutternes Nytår": a Danish New Year's Eve drinking game played on everyone's own phone. One player creates a room (4-letter code), the others join, and the host drives the rounds (up to 20 players). It is a plain TypeScript + Vite single-page app with no framework, backed by a free Supabase project. Live at https://jah-stok.github.io/gutternes-Nyt-rs-Druk-app/.

## Commands

```bash
npm install
npm run dev                              # Vite dev server
npm test                                 # vitest run (all tests)
npx vitest run src/game/logic.test.ts    # one test file
npx vitest run -t "name of the test"     # tests matching a name
npm run build                            # tsc --noEmit (type check) + vite build into dist/
```

There is no linter; `tsc` runs with `strict`, `noUnusedLocals` and `noUnusedParameters`, so unused code fails the build. Pushing to `main` runs the tests, builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`). Vite's `base` is `/gutternes-Nyt-rs-Druk-app/` to match the Pages path.

## Architecture

**One shared JSON state per room.** The whole game lives in `rooms.state` (`GameState` in `src/game/types.ts`), a JSON column in Supabase. Per-player input that many people send at once is kept out of it, in separate tables: `votes`, `answers` and `ready` (keyed by room and round), plus `players`. A `RoomSnapshot` (`src/net/room.ts`) bundles the room row with those rows and is what the UI renders from.

**Layers:**
- `src/game/`: pure game logic with no DOM or network. Functions take a `GameState` (plus players, an injectable `rng` and `now`) and return a new state. This is where the tests are concentrated.
- `src/game/games/`: the mini-games (Vandfald, Kongens bæger, Quiz, Flip the cup, Drik hvis…, and more). `types.ts` defines the `GameRound` union, and `framework.ts` holds the registry (`ALL_KINDS`, `IMPLEMENTED`, minimum player counts, labels, `startGame`). Card and question content lives in files such as `content.ts`, `quizQuestions.ts` and `drikhvisContent.ts`.
- `src/net/`: Supabase access. `room.ts` handles create/join, the realtime subscription, snapshot reads and writes. `identity.ts` holds the per-device player id and the last room (for rejoining after a reload). `cards.ts` handles "Vores kort", the group's own cards protected by a shared passphrase.
- `src/ui/`: DOM screens built with the tiny `h()` helper in `render.ts` (no virtual DOM; screens are rebuilt from the snapshot). `actions.ts` turns snapshots into next states, and `viewModel.ts` holds derived view data. `ui/games/index.ts` dispatches the `game` phase to each mini-game screen and moves the host's buttons into a sticky bar.
- `src/main.ts`: the app loop. It subscribes to the room, re-renders on each snapshot, and as host runs the automatic steps (reveal when all have voted, auto-advance, timers).

**Host-authoritative writes with compare-and-set.** Only the host advances the state. Automatic advances go through `setStateIf` (`net/room.ts`), which writes only if `state.round` and `state.phase` in the database still match what the host saw. This prevents double advances when several events arrive at once. Every write stamps `state.v = APP_VERSION` (`src/config.ts`). Bump `APP_VERSION` when a release changes the shared state format; clients detect a newer state version from the host.

**Realtime updates.** `subscribe()` applies a realtime change to the last snapshot straight away when the payload is enough (`applyChange`), then confirms with a refetch. A fetch scheduler merges bursts of events into one fetch. Presence uses a heartbeat RPC (`touch_player`) and the host prunes players who are gone (`prune_players`); see `game/presence.ts`.

**Adding a mini-game** touches: `GameKind` and a `…Round` type in `game/games/types.ts`, an `init…` function plus tests in `game/games/`, the registry in `framework.ts`, a screen in `ui/games/` wired into `ui/games/index.ts`, and usually resolve/next-state helpers in `ui/actions.ts` plus a host auto-step in `main.ts`.

**State compatibility.** Many `GameState` fields are optional because rooms created by older versions must keep working (for example, `cards` is missing in v1 and falls back to `round`). New fields should be optional with a sensible default.

## Database

SQL migrations are in `supabase/migrations/` (numbered `001_…` and up). They are applied to the hosted Supabase project (earlier via the Supabase MCP `apply_migration`, followed by a security advisor check). Some client code tolerates a migration not being applied yet (see the comments on `touchPlayer` and the player read). The Supabase URL and publishable key in `src/config.ts` are public by design; access is controlled by RLS and RPCs in the migrations.

The free Supabase plan pauses the project after a week without activity. `.github/workflows/keep-alive.yml` reads one row every day to prevent that. Before New Year's Eve, check that the project is not paused and test with two phones.

## Conventions

- All user-facing text is Danish. Code identifiers and comments are in English.
- Design rules are in `docs/design-system.md`. The current look is "v3 – Pop-show", and its tokens live in `:root` in `src/styles.css`. Colour contrast is tested in `src/ui/palette.test.ts`, which reads `styles.css` through Vite's `?raw` import (enabled in `vite.config.ts`). Key rules: tap targets are at least 56px, buttons show "Vent…" and are disabled while a network call runs, no emoji as functional icons, and `prefers-reduced-motion` is respected.
- Plans and specs for earlier feature rounds are in `docs/superpowers/`.
