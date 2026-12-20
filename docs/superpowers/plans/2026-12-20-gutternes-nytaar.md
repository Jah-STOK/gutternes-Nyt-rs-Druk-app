# Gutternes Nytår – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile web party/drinking game where friends join a room by code on their own phones and play synchronized cards, including their own private inside-joke cards.

**Architecture:** Static Vite + TypeScript site (no framework) on GitHub Pages. Supabase Postgres holds rooms/players/votes; Supabase Realtime (postgres_changes) pushes updates to every phone. The host's phone is authoritative: it draws the next card with pure game logic and writes it into `rooms.state`; everyone else renders `rooms.state`. Custom cards live behind security-definer RPCs guarded by a deck password, so they are not readable with the public anon key alone.

**Tech Stack:** Vite 6, TypeScript (strict), Vitest, @supabase/supabase-js v2, plain CSS. Node 20+.

**Spec:** `docs/superpowers/specs/2026-12-20-nytaars-drukspil-design.md`

## Global Constraints

- All UI text in Danish. App name: "Gutternes Nytår".
- Supabase URL: `https://mnjwiwrlihgxokxszfyz.supabase.co`; publishable key `sb_publishable_-iIU4ik6pcZduist3C6wsw_aHy2Fy0V` (public by design; put in `src/config.ts`).
- Room codes: 4 uppercase letters from `ABCDEFGHJKLMNPRSTUVWXYZ` (no I/O/Q to avoid confusion).
- Mobile first: min tap target 56px, base font ≥ 20px, dark background (`#0b0b1a`) with gold accent (`#f5c542`).
- Vite `base` must be `/gutternes-Nyt-rs-Druk-app/` (GitHub Pages project path).
- No login. Player identity = UUID in `localStorage` key `gn_player_id`, so a reloaded/locked phone rejoins as the same player.
- Never commit secrets; only the publishable key is allowed in code.
- Max 15 players per room. The 16th join is rejected with "Rummet er fuldt (max 15)". Player lists and vote buttons use a 2-column grid that fits 15 on a 360×640 screen with vertical scroll only.

## Review Focus

1. Phone locks / reloads mid-game → reopening the site rejoins the same room as the same player (Task 4 test `rejoin keeps player id`).
2. Host's phone dies → any player can tap "Bliv vært" to take over hosting (Task 4 test `claimHost sets host_id`).
3. Fewer than 2 players → "Start" disabled; vote cards with 2 players still produce a result (Task 2 test `tally with tie picks all tied`).
4. Deck runs out → reshuffle used cards instead of crashing (Task 2 test `drawNext reshuffles when empty`).
5. Duplicate name in a room → join rejected with Danish message "Navnet er taget" (Task 4 test).

---

### Task 1: Scaffold + database

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/config.ts`, `src/styles.css`, `.gitignore`
- Create: `supabase/migrations/001_init.sql`

**Interfaces:**
- Produces: `src/config.ts` exports `SUPABASE_URL: string`, `SUPABASE_KEY: string`. `npm test` runs Vitest, `npm run build` outputs `dist/`.

- [ ] **Step 1:** `npm create vite@latest . -- --template vanilla-ts` equivalent by hand; add `vitest`, `@supabase/supabase-js`. Scripts: `dev`, `build`, `test` (`vitest run`).
- [ ] **Step 2:** Write `001_init.sql`:
  - `rooms(code text pk, host_id uuid not null, state jsonb not null default '{}', created_at timestamptz default now())`
  - `players(id uuid pk, room_code text references rooms on delete cascade, name text not null, joined_at timestamptz default now(), unique(room_code, name))`
  - `votes(room_code text references rooms on delete cascade, round int, voter_id uuid, target_id uuid, primary key(room_code, round, voter_id))`
  - `custom_cards(id uuid pk default gen_random_uuid(), deck text not null, type text not null check (type in ('mest','udfordring','aldrig','regel')), text text not null, created_at timestamptz default now())`
  - RLS on all four. `rooms`, `players`, `votes`: anon select/insert/update/delete allowed (party game, accepted risk). `custom_cards`: no anon policies.
  - RPCs `security definer`: `list_cards(p_deck text) returns setof custom_cards`, `add_card(p_deck text, p_type text, p_text text) returns custom_cards`, `delete_card(p_deck text, p_id uuid) returns void`. Each requires `length(p_deck) >= 6`.
  - Add `rooms`, `players`, `votes` to publication `supabase_realtime`.
- [ ] **Step 3:** Coordinator applies migration via Supabase MCP `apply_migration` and runs `get_advisors` (security). Expected: no ERROR-level advisors besides intended open policies.
- [ ] **Step 4:** `npm run build` → exit 0. Commit.

### Task 2: Game logic (pure, tested)

**Files:**
- Create: `src/game/types.ts`, `src/game/logic.ts`, `src/game/cards.ts`
- Test: `src/game/logic.test.ts`

**Interfaces:**
- Produces:
  - `type CardType = 'mest' | 'udfordring' | 'aldrig' | 'regel'`
  - `interface Card { id: string; type: CardType; text: string; rounds?: number }` (`text` may contain `{spiller}` and `{spiller2}`)
  - `interface Player { id: string; name: string }`
  - `interface ActiveRule { text: string; untilRound: number }`
  - `interface GameState { phase: 'lobby' | 'card' | 'result' | 'midnight'; round: number; deck: string[]; used: string[]; current?: { card: Card; text: string; targets: string[] }; rules: ActiveRule[]; result?: { loserIds: string[] } }`
  - `newGame(cards: Card[], rng?: () => number): GameState`
  - `drawNext(state: GameState, cards: Card[], players: Player[], rng?: () => number): GameState`: picks next id, fills `{spiller}`/`{spiller2}` with distinct random player names (targets = their ids), increments round, drops rules where `untilRound < round`, adds a rule for `regel` cards (`untilRound = round + (card.rounds ?? 5)`).
  - `tally(votes: { target_id: string }[]): string[]`: ids with max votes (all tied).
- `src/game/cards.ts` exports `DEFAULT_CARDS: Card[]`: at least 25 per type, Danish, New Year's flavoured, written fresh (no text copied from existing apps).

- [ ] **Step 1:** Write tests: `newGame shuffles all ids into deck`, `drawNext substitutes distinct players`, `drawNext reshuffles when empty`, `regel card adds rule that expires`, `tally with tie picks all tied`, `tally empty returns []`. Use seeded rng.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS. Commit.

### Task 3: Card content

Folded into Task 2's `cards.ts` (content authored there); reviewer checks tone and Danish.

### Task 3b: Imposter logic

**Files:**
- Create: `src/game/imposter.ts`, `src/game/words.ts`
- Test: `src/game/imposter.test.ts`
- Modify: `src/game/types.ts` (add `phase: 'imposter'` and `imposter?: ImposterRound` on GameState)

**Interfaces:**
- Produces:
  - `interface ImposterRound { category: string; word: string; imposterIds: string[]; revealed: boolean }`
  - `imposterCount(n: number): number`: returns 1 for 3–6, 2 for 7–11, 3 for 12–15, and 0 below 3.
  - `startImposter(state: GameState, players: Player[], rng?): GameState`: increments round, sets phase `'imposter'`, picks a random word and imposters (distinct), clears `current` and `result`.
  - `roleFor(round: ImposterRound, playerId: string): { isImposter: boolean; text: string }`. A non-imposter gets the word. An imposter gets "Du er imposter! Kategori: {category}".
  - `imposterOutcome(round, votedOutIds: string[]): 'impostere_drikker' | 'alle_andre_drikker'`. If all imposters are in votedOutIds, imposters drink.
  - `topVoted(votes: { target_id: string }[], n: number): string[]`: the n ids with the most votes (ties broken by first seen). Each player casts one vote; the imposters' "voted out" set = `topVoted(votes, imposterIds.length)`.
  - `words.ts` exports `IMPOSTER_WORDS: { category: string; words: string[] }[]`. At least 8 Danish categories (fx Nytår, Mad, Dyr, Steder i Danmark, Film, Sport, Job, Ting i et køkken) × 12 words.
- Integration: `drawNext` treats a special card `{ id: 'imposter', type: 'udfordring' }` as a trigger. Ruling: instead, the host UI shows an "Imposter-runde" button and auto-starts one roughly every 10th round when players ≥ 3. Logic for this goes in `shouldAutoImposter(round: number, n: number): boolean`, which returns true when `round > 0 && round % 10 === 0 && n >= 3`.
- [ ] Tests: imposterCount boundaries (2→0, 3→1, 6→1, 7→2, 11→2, 12→3, 15→3), startImposter picks distinct imposters of the right count among 15 players, roleFor texts, imposterOutcome both branches, topVoted, shouldAutoImposter. RED → implement → GREEN → commit.

### Task 4: Room service (Supabase + realtime)

**Files:**
- Create: `src/net/supabase.ts`, `src/net/room.ts`, `src/net/identity.ts`
- Test: `src/net/room.test.ts` (mock supabase client)

**Interfaces:**
- Consumes: `GameState`, `Player` from Task 2; config from Task 1.
- Produces:
  - `getPlayerId(): string` (creates/reads `gn_player_id`)
  - `makeRoomCode(rng?): string`
  - `createRoom(name: string): Promise<{ code: string }>`: inserts room with `host_id = getPlayerId()` and `state = { phase: 'lobby', … }`, then joins.
  - `joinRoom(code: string, name: string): Promise<void>`: upsert on `id`; name conflict with another id → throw `Error('Navnet er taget')`; missing room → `Error('Rummet findes ikke')`.
  - `subscribe(code, onChange: (s: { room: {host_id: string; state: GameState}; players: Player[]; votes: {voter_id:string;target_id:string;round:number}[] }) => void): () => void`: initial fetch + postgres_changes on all three tables filtered by `room_code`/`code`; re-fetch on change.
  - `setState(code, state: GameState): Promise<void>`, `vote(code, round, targetId)`, `claimHost(code)`, `leaveRoom(code)`.
  - Remembers last room in `localStorage` key `gn_last_room` for auto-rejoin.
- [ ] **Step 1:** Tests: `makeRoomCode uses allowed alphabet`, `rejoin keeps player id`, `joinRoom rejects taken name`, `joinRoom rejects 16th player`, `claimHost sets host_id`. → FAIL.
- [ ] **Step 2:** Implement. → PASS. Commit.

### Task 5: Screens and game flow

**Files:**
- Create: `src/ui/render.ts` (tiny `h()` helper + screen switch), `src/ui/start.ts`, `src/ui/lobby.ts`, `src/ui/game.ts`
- Modify: `src/main.ts`, `src/styles.css`

**Interfaces:**
- Consumes: Tasks 2 and 4.
- Behaviour:
  - Start: name field, "Opret spil", code field + "Deltag". Auto-rejoin from `gn_last_room`.
  - Lobby: big room code, player list, host sees "Start" (disabled under 2 players), a small "⋯" menu on every screen holds "Bliv vært" (calls `claimHost`) and "Forlad spil".
  - Card: type label + big text, active rules strip. `mest` cards show player buttons for voting; when all have voted (or host taps "Vis resultat") show result "{navne} drikker!". Host gets "Næste kort".
  - Imposter phase: each phone shows its own `roleFor` text behind a "Hold for at se" press-and-hold reveal, so neighbours can't peek. Host has "Afstemning", and then the vote UI is reused (votes for this round). The result screen shows who the imposters were, the word, and the outcome text "Imposterne drikker!" / "Alle andre drikker!". Host also has a manual "Imposter-runde" button in the card view (disabled under 3 players).
  - Card colors per type: mest=purple, udfordring=red, aldrig=teal, regel=gold.
- [ ] **Step 1:** Implement; verify by running `npm run dev` and a Playwright script opening two browser contexts that create/join a room and see the same card. Screenshot both. Commit.

### Task 6: "Vores kort" (custom cards)

**Files:**
- Create: `src/ui/ourCards.ts`, `src/net/cards.ts`
- **Interfaces:** `listCards(deck)`, `addCard(deck, type, text)`, `deleteCard(deck, id)` via RPC. Deck password stored in `localStorage` `gn_deck`. Host's `createRoom` loads custom cards (if deck set) and merges with `DEFAULT_CARDS`; custom cards drawn with 2× weight.
- Screen: deck password field, type picker, text field with hint "Brug {spiller} for en tilfældig person", list with delete.
- [ ] Implement + Playwright check that an added card appears in list. Commit.

### Task 7: Midnight countdown + fireworks

**Files:**
- Create: `src/ui/countdown.ts`, `src/ui/fireworks.ts`
- Test: `src/ui/countdown.test.ts`
- **Interfaces:** `msToMidnight(now: Date): number` (local time to next 00:00); `isMidnightWindow(now: Date): boolean` (true from 23:59:00 to 00:05:00).
- Header shows "HH:MM:SS til 2027"-style countdown (year computed). In window: full-screen giant seconds countdown, then canvas fireworks and "GODT NYTÅR!" for 5 min, then back to game. Works client-side on each phone (no sync needed, phones share clock).
- Tests: `msToMidnight at 23:00 is 3600000`, `isMidnightWindow at 23:59:30 true, 23:58 false, 00:04 true`.
- Commit.

### Task 8: Deploy to GitHub Pages

**Files:**
- Create: `.github/workflows/deploy.yml` (on push to `main` + workflow_dispatch: checkout, setup-node 20, `npm ci`, `npm test`, `npm run build`, upload-pages-artifact `dist`, deploy-pages).
- Modify: `README.md` (Danish: how to play, the link, remember to wake Supabase before Dec 31).
- [ ] Coordinator: user makes repo public; enable Pages with source "GitHub Actions"; merge to `main` (with user's OK); confirm the live URL loads on a phone viewport via Playwright.
