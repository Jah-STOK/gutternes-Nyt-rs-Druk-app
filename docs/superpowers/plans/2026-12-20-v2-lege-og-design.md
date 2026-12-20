# Gutternes Nytår v2 – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Add six synced mini-games (vandfald, kongens bæger, rød/sort-høj/lav, sandhed/konsekvens, nytårsforsæt, nytårsquiz), 100+ new New Year cards, and a much prettier UI.

**Architecture:** Extend the existing host-authoritative state machine: `GameState.phase` gains `'game'`, and `GameState.game?: GameRound` (discriminated union by `kind`). Pure game logic lives in `src/game/games/*.ts` with tests. Player free-text/choice input goes to a new `answers` table (realtime). Screens live in `src/ui/games/*.ts`. Visual overhaul first, so new screens reuse its components.

**Tech Stack:** Vite 6, TypeScript strict, Vitest, supabase-js v2, plain CSS. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-20-lege-og-design.md` (v1 spec `2026-12-20-nytaars-drukspil-design.md` still binds).

## Global Constraints

- All UI text in Danish; no text copied from existing apps; fresh content.
- Host phone is the only writer of `rooms.state`. Players write only their own `votes`/`answers` rows.
- Tap targets ≥ 56px, base font ≥ 20px, no horizontal scroll at 360px with 15 players, safe-area insets, `prefers-reduced-motion` respected.
- No `innerHTML` with dynamic content; all text via `h()` text nodes.
- Dev-only demo (`?demo=...`) must stay out of the prod bundle.
- Existing features keep working: rooms, 15 players, Vores kort, imposter (every 10th round), countdown, host takeover, rejoin.
- Every commit message ends with:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01EaUMZoFZYmJrf8oJ7uehuz`

## Review Focus

1. Player joins mid-game during a mini-game → sees the current game screen, can answer if the game accepts late answers (forsæt/quiz) (Task 3 test `late joiner can answer`).
2. Host taps "Lege" twice fast → only one game starts (busy guard covers new host actions) (Task 2).
3. Chosen player in rød/sort leaves → host can tap "Spring over" to pick another (Task 4 test).
4. Nytårsforsæt with < 3 players → game disabled in menu with reason (Task 5 test).
5. Round 70 hits both imposter (every 10th) and game (every 7th) → imposter wins (Task 2 test `imposter beats game on round 70`).

---

### Task 1: Visual overhaul + shared components

**Files:** Modify `src/styles.css`, `index.html`, `src/ui/render.ts`, `src/ui/lobby.ts`, `src/ui/game.ts`, `src/ui/start.ts`, `src/ui/room.ts`, `src/ui/ourCards.ts`, `docs/design-system.md`. Create `src/ui/icons.ts`, `src/ui/confetti.ts`, `src/ui/chips.ts`, test `src/ui/chips.test.ts`.

**Interfaces (produces):**
- `icon(name: IconName, size?: number): SVGElement`. Inline SVG (stroke icons, currentColor). Names: `'menu' | 'crown' | 'users' | 'play' | 'next' | 'dice' | 'cards' | 'vote' | 'eye' | 'logout' | 'back' | 'trash' | 'plus' | 'sparkles' | 'glass' | 'mask'`.
- `confettiBurst(opts?: { count?: number }): void`. Canvas overlay, auto-removes after ~2.5s, no-op with reduced motion.
- `playerColor(id: string): string`: deterministic hue from id (hsl, ≥4.5:1 contrast for white text on it). `initials(name: string): string` (1–2 uppercase letters).
- `playerChip(p: Player, opts?: { me?: boolean; host?: boolean; selected?: boolean; onClick?: () => void }): HTMLElement`. Used by lobby and all vote grids.
- CSS: `.card` gets glass look plus a `flip-in` animation keyed on round (add class when the card id changes). The new palette is a night gradient `#0b0b1a → #1b1240 → #2a0f3d` with gold `#f5c542` glow. It must be written into `docs/design-system.md`.
- Tests: `playerColor is stable and differs for different ids`, `initials('jens-peter') === 'JP'`, `initials('Mikkel') === 'MI'`.
- [ ] Use ui-ux-pro-max guidance already in docs/design-system.md. Implement, run tests and build, then screenshot the demo screens (390×844, 360×640) and look at them. Commit.

### Task 2: Game framework + answers table + Vandfald + Sandhed/konsekvens

**Files:** Create `supabase/migrations/002_answers.sql`, `src/game/games/types.ts`, `src/game/games/framework.ts`, `src/game/games/vandfald.ts`, `src/game/games/sandhed.ts`, `src/game/games/content.ts`, tests `src/game/games/*.test.ts`, `src/ui/games/menu.ts`, `src/ui/games/vandfald.ts`, `src/ui/games/sandhed.ts`. Modify `src/game/types.ts`, `src/net/room.ts` (answers in snapshot + `answer()`), `src/ui/actions.ts`, `src/ui/game.ts`.

**Interfaces (produces):**
- SQL: `answers(room_code text references rooms on delete cascade, round int, player_id uuid, value text not null check (length(value) <= 200), primary key(room_code, round, player_id))`, RLS anon all, added to `supabase_realtime`. The controller applies it via MCP.
- `RoomSnapshot.answers: { player_id: string; round: number; value: string }[]` (all rounds; UI filters by round). `answer(code, round, value): Promise<void>` upserts own row. Subscribe also listens on `answers` (filter `room_code=eq.X`) plus the unfiltered DELETE pattern.
- `type GameKind = 'vandfald' | 'kongen' | 'rodsort' | 'sandhed' | 'forsaet' | 'quiz'`
- `type GameRound = VandfaldRound | KongenRound | RodSortRound | SandhedRound | ForsaetRound | QuizRound`, each with `kind`. Task 2 defines all six interfaces in `src/game/games/types.ts`; later tasks implement logic.
  - `VandfaldRound { kind:'vandfald'; starterId: string; direction: 'med' | 'mod' }`
  - `SandhedRound { kind:'sandhed'; playerId: string; choice?: 'sandhed' | 'konsekvens'; text?: string }`
  - `KongenRound { kind:'kongen'; deck: string[]; drawn: string[]; kings: number; current?: string; extra?: string }`. Card codes are like `'H10'`, `'SA'`, `'DK'`.
  - `RodSortRound { kind:'rodsort'; playerId: string; deck: string[]; stage: 'farve' | 'hojlav'; prev?: string; current?: string; guess?: string; correct?: boolean }`
  - `ForsaetRound { kind:'forsaet'; stage: 'skriv' | 'gaet' | 'svar'; order: string[]; index: number }` (order = player ids whose answer is shown)
  - `QuizRound { kind:'quiz'; qIndex: number; questionIds: number[]; reveal: boolean }`
- `GameState` gains `phase:'game'` and `game?: GameRound`. `drawNext` and `startImposter` clear `game`.
- `startGame(state: GameState, kind: GameKind, players: Player[], rng?): GameState`: increments round, sets phase/game via a per-kind `init`. It throws Danish errors for unmet minimums.
- `minPlayers(kind): number`: vandfald 2, kongen 2, rodsort 2, sandhed 2, forsaet 3, quiz 2. `gameLabel(kind): string`, which gives Danish menu names.
- `shouldAutoGame(round: number, n: number): boolean`: `round > 0 && round % 7 === 0 && !shouldAutoImposter(round, n) && n >= 2`. `nextState` uses it to pick a random allowed kind.
- `content.ts`: `SANDHED: string[]` (≥30), `KONSEKVENS: string[]` (≥30), `{spiller}` allowed in konsekvens.
- Sandhed flow: the chosen player's phone shows two big buttons and writes their choice via `answer()`. The host reads the answer and sets `choice` and `text` (random from list, `{spiller}` filled with another player). Everyone sees it. The host then taps "Tilbage til kort".
- Menu: the host-only "Lege" button (icon `dice`) next to "Næste kort" opens a sheet listing six games with their minimum player counts. Disabled games show the reason ("Kræver mindst 3 spillere"). All host game actions go through the existing busy guard.
- Tests: `startGame vandfald picks starter among players`, `minPlayers gates forsaet`, `shouldAutoGame round 7 true, 14 true, 70 false (imposter), 10 false`, `imposter beats game on round 70` via nextState, `drawNext clears game`, `sandhed resolve picks text from right list`, `answers filtered by round`.
- [ ] TDD the pure parts, implement the screens, add demos `?demo=menu`, `?demo=vandfald`, `?demo=sandhed`, screenshot them, commit.

### Task 3: Kongens bæger

**Files:** `src/game/games/kongen.ts` (+test), `src/ui/games/kongen.ts`. Modify the dispatch in `src/ui/game.ts`.

**Interfaces:**
- `newDeck(rng): string[]` returns a shuffled list of 52 codes (`S|H|D|C` + `A,2..10,J,Q,K`).
- `drawKongen(r: KongenRound, rng): KongenRound` pops the next card and increments `kings` on K. For a 4 card it sets `extra` to a random neutral group ("alle med briller", "alle i sort tøj", "alle der er yngre end værten", ≥8 options).
- `ruleFor(code: string, kings: number): { title: string; text: string }` gives the Danish rule per rank (see spec). The 4th K text is "Du drikker kongens bæger! 👑".
- The screen shows a big playing card (CSS-drawn, suit symbol ♠♥♦♣ in red/black), the rule, and the number of kings drawn ("Konger: 2/4"). The host gets "Træk kort" and "Tilbage til kort". After the 4th king only "Tilbage til kort" is offered.
- Tests: `newDeck has 52 unique`, `fourth king detected`, `ruleFor('HA')` is vandfald, `extra set on 4`, `late joiner can answer` (put in forsaet task; here: state renders for any player).
- [ ] TDD, implement, add the `?demo=kongen` demo, screenshot, commit.

### Task 4: Rød eller sort / Høj eller lav

**Files:** `src/game/games/rodsort.ts` (+test), `src/ui/games/rodsort.ts`.

**Interfaces:**
- `initRodSort(players, rng)` picks a random player and a new deck, with stage `'farve'`.
- The chosen player's phone shows the buttons "Rød" / "Sort" (stage farve) or "Højere" / "Lavere" (stage hojlav, comparing against `prev`; ace high; a tie counts as wrong). The player writes the choice via `answer()` with value `'rod'|'sort'|'hoj'|'lav'`.
- `resolveRodSort(r, guess, rng): RodSortRound` draws the next card and sets `current`, `guess` and `correct`. After a farve resolution it moves to stage hojlav with `prev = current`.
- The host applies the resolution when it sees the answer for the current round (auto, once, guarded like auto-result). Everyone sees the card flip and "Rigtigt! Giv 2 tåre væk" / "Forkert! Drik 2 tåre". The host has "Næste spiller" (new chosen player, stage farve), "Spring over" (pick another player, e.g. if the chosen one left) and "Tilbage til kort". Each guess uses a new round number so answers don't collide.
- Tests: colour correctness for H/D red, S/C black; higher/lower with ace high; tie wrong; `spring over picks different player`.
- [ ] TDD, implement, add the `?demo=rodsort` demo, screenshot, commit.

### Task 5: Nytårsforsæt + Nytårsquiz

**Files:** `src/game/games/forsaet.ts`, `src/game/games/quiz.ts`, `src/game/games/quizQuestions.ts` (+tests), `src/ui/games/forsaet.ts`, `src/ui/games/quiz.ts`.

**Interfaces:**
- Forsæt:
  - Stage `skriv`: everyone (including the host) types a resolution (≤120 chars) and submits via `answer(round)`. The UI shows "x/y har skrevet". The host taps "Gæt" when ≥3 have written, which creates `order` (shuffled ids of writers) and stage `gaet`, index 0, on a new round.
  - Stage `gaet`: everyone sees the text (taken from answers of the *skriv* round, which is kept in the state as `writeRound: number`; add that field) and votes on a player via the existing `vote()` for the current round. The host taps "Vis svar", giving stage `svar` with the reveal "Det var {navn}!" and drink text.
  - `forsaetOutcome(authorId, votes): { authorDrinks: number; wrongIds: string[] }`. If nobody guessed right, the wrong guessers drink.
  - The host taps "Næste forsæt" (index+1, new round) or "Tilbage til kort" after the last one.
- Quiz:
  - `QUIZ: { q: string; options: [string, string, string, string]; correct: 0|1|2|3 }[]`, ≥30 Danish New Year/Denmark questions. Facts must be well-established (e.g. traditions, kransekage, Rådhusuret, the Kongens nytårstale at 18:00, 12 slag, Danish nytårsforsæt). Avoid exact statistics.
  - `initQuiz(rng)` picks 8 question ids. Everyone answers via `answer()` with `'0'..'3'`, and the UI shows "x/y har svaret". The host taps "Vis svar" (reveal), and everyone sees the right answer highlighted plus the list "Drikker: …" of wrong or missing answers. "Næste spørgsmål" moves to a new round. After the 8th question a summary shows the top scorer, who may give 5 tåre out; scores are computed from answers across the quiz rounds via `quizScores(...)`.
- Tests: `forsaetOutcome` both branches, `forsaet needs 3 writers`, `late joiner can answer` (an answer for the current round from a player not present at start counts), `quizScores`, `QUIZ has ≥30 valid entries`.
- [ ] TDD, implement, add the `?demo=forsaet` and `?demo=quiz` demos, screenshot, commit.

### Task 6: 100+ new New Year cards

**Files:** Modify `src/game/cards.ts` and its test (counts).

- Add ≥25 per type (mest, udfordring, aldrig, regel), New Year themed: champagne, kransekage, raketter, kongens tale, 12-slag, nytårsforsæt, hatte og bordbomber, Rådhuspladsen, tømmermænd 1. januar, at hoppe ind i det nye år fra en stol, osv. Ids continue the existing numbering, and there are no duplicates of existing texts. The test asserts ≥50 per type.
- [ ] Commit.

### Task 7: Deploy + live verification (controller)

- Apply migration 002 via MCP (done when Task 2 lands), run advisors.
- After the final review, ask the user before merging to `main`; once approved, push and confirm the Pages workflow succeeds.
- Run the Playwright 3-phone script against `vite preview` of the prod build, covering each game.
