# Status

Last updated 2026-12-13. Nothing below is committed yet: it's waiting for review.

## Done (uncommitted)

**Tooling**
- `pyproject.toml`: ruff config (lint clean), `[dependency-groups] dev` for uv, `uv.lock` pins every Python package.
- Test client dependency `httpx` → `httpx2` (Starlette 1.10 deprecated httpx; the warning is gone).
- `.github/workflows/ci.yml` (Linux + Windows, Python 3.11 + 3.13, ruff, pytest with Stockfish on Linux; frontend
  typecheck, vitest, build) and `release.yml` (tag `v*` → zip on a GitHub release). Not run yet: they first run
  when pushed.
- Frontend tests: vitest + `web/src/solver.test.ts` (6 tests on the puzzle solver, chess.js only, no DOM).

**Analysis**
- Database migrations are versioned (`PRAGMA user_version`), with an automatic backup before new ones apply.
- Analysis runs as a pool of engines (`[engine] workers`, 0 = auto). Two bugs found and fixed on the way:
  - thread 0 was never woken to make puzzles when another thread finished a game;
  - puzzle generation held the SQLite write lock across its engine searches (longest wait measured for another
    writer: 15.4 s, over the 5 s busy_timeout), so at depth 16 other threads' games failed with an error.
    It now commits per puzzle: longest wait 0.01 s.
- New labels: `book` (moves still in the ECO opening table), `only_move` (a second search without the best move, run only where the best move was played),
  `missed_chance` (didn't punish the opponent's mistake or blunder). Existing analyses get `book` automatically
  (re-tag on startup); `only_move` needs a re-analysis.

**Bugs**
- The AI prompt uses the player's rating from the games instead of a fixed "about 1200".
- Puzzles from your own games start at your puzzle rating, and their rating learns from your results.
- Found while locking dependencies: python-chess 2.0 (what a fresh `run.bat`/`run.sh` install gets today)
  removed `GameNode.comment`, which crashed the opening lessons. `lessons._comment` now handles 1.x and 2.x.

- **"Best" on a hung queen in a lost position** (game 42, 32.c5, -10.8 → -25.1). Stockfish was right; the
  labels weren't: win% caps at ±10 pawns and saturates from about ±7, so in decided positions every move
  had 0 win% loss and came out "best". `review.classify` now also takes centipawn loss (200/400/700 cp →
  inaccuracy/mistake/blunder) and keeps the harsher of the two; below about ±7 pawns win% is always the
  harsher, so normal positions are unchanged. Mate scores skip the cp check (win% already handles them).
  `tactics.tag_run` re-derives labels from the stored evals and `tactics.VERSION` 3 → 4, so existing
  analyses are re-labelled in the background at the next start (no engine re-run).
  Game 42 now: 32.c5 blunder, 32...dxc5 blunder (didn't take the free queen), 33.d4 inaccuracy,
  34.Qb4+ and 34...Kd7 blunders.
- **Review of every place that reads move labels** (same session), found and fixed:
  - Missed forced mates were "good" (mate → +15 is a ~2.5% win drop; mates skip the cp check): 22 on the real
    data, one a mate in 1. `review.label` (now the single entry point for analysis and re-tagging) makes a
    thrown-away mate in ≤ 3 a mistake, a longer one an inaccuracy (the engine's own move stays best).
  - Explanation text for the new labels said "winning chances went from 2% to 2%": in a decided position
    it now gives the eval change; the critical-moment tooltip in `game.ts` likewise ("−0%" → eval change).
  - Two definitions of "book": the review needed each move listed in `book`, the Openings page accepts any
    known position (transpositions). They disagreed on 6 of 43 games (e.g. 1.Nf3 Nc6 2.e4 e5 3.d4 =
    Scotch: review said 2.e4 left book). `tactics.book_plies` now uses the Openings rule.
  - Progress tag shares counted `DISTINCT ply` across games of a month: 2026-11 had 13 fork and 33
    hanging-piece moves, shown as 11 and 25. Now counts moves.
  Measured on a copy of the real database after all fixes (43 runs, 2745 moves): 134 labels change. Your
  1373 moves: best 806 → 772, good 245 → 221, inaccuracy 86 → 110, mistake 45 → 64, blunder 104 → 112,
  book 87 → 94.
  Not changed (decide): 9 re-labelled moves have an imported AI explanation written for the old label
  (explanations are keyed by position + move only); game accuracy still uses win% as Lichess does, so a
  hung queen in a lost position barely lowers it.

- **Stale AI explanations deleted** from the real database: 11 (9 re-labelled errors + 2 now book moves);
  backup `data/backups/chezz-pre-explanation-cleanup-20261213-193954.db`; 461 remain.
- **Book moves left out of Insights rates** (`weakness.profile`: overall, phases, time, phase accuracy).
  Real data: opening 30.1 errors / 100 moves (24.6 with book moves), middlegame 24.7, endgame 10.7,
  overall 22.4; "Opening play" now ranks 3rd in "What costs you the most".

**Puzzle explanations ("Why it works")** (plan approved 2026-12-13)
- `puzzles.explain_solution`: python-chess only (no engine), for Lichess and own puzzles. One sentence per
  solver move with move numbers (checkmate / back rank, captures incl. "undefended", promotion, fork and its
  targets, skewer, discovered attack, pin, check / discovered / double check, else "prepares <next move>"),
  the reply before it ("(forced)" when it was the only legal move), a result (checkmate, material won, or
  "no good answer to the threat" when the line stops on a fork/pin/skewer), and one-line definitions of the
  puzzle's themes (`THEME_TEXT`). Own puzzles also get the move you played and the eval before → after.
- `tactics.motif_squares` returns the squares behind each motif; `motifs` is now `set(motif_squares(...))`,
  so tagging and puzzle text can't disagree.
- `web/src/puzzles.ts`: "Why it works" card, hidden until the puzzle ends (solved, failed or solution shown).
- Checked in headless Edge on a copy of the data (light/dark, 1440/900 px, own + Lichess, via Show
  solution). Read 20 real explanations; fixed on the way: king listed first in forks, discovered check
  said twice, lines ending on a fork said "wins no material", same SAN for both sides ("gxh3, gxh3").
  Known limit: quiet positional moves only get "is a quiet move that leaves no good defence".

**Pre-release check (2026-12-13)**: no secrets in any commit (`GH_TOKEN` in release.yml is GitHub's own
per-run token); no `data/`, `*.db`, `config.toml` or PGNs other than `samples/games.pgn` ever committed;
commits use the GitHub no-reply address; screenshots and samples use made-up players. Fixed: the release
zip left out `web/public/` (piece sets, their licences, favicon), so a rebuild from the zip lost them;
`build_frontend_if_stale` now also watches `web/public/`. Zip checked: 246 files, 62 piece files, no data.

**First CI run (cd4d0b0) failed** in all four Python jobs, Frontend passed. Cause: `test_frontend_is_served`
needs `web/dist`, which only exists after a frontend build (present locally, absent in CI's Python jobs).
Now skipped when the interface isn't built. Fresh clone: 140 passed, 1 skipped on Python 3.12 and 3.11.
Not reproduced locally: the Linux engine tests with Ubuntu's Stockfish package.

**Interface (approved mockups, built 2026-12-13)**
- Game review (`web/src/game.ts`, `evalgraph.ts`): accuracy in the header; summary chips for your moves
  (click one to jump to the next such move); coach card first next to the board (labels incl. Only move /
  Missed chance badges, eval before → after, engine line with Show all, **Show the better move**, **Next
  mistake** / `N`); move list fills the rest of the column (book moves muted, only moves underlined);
  full-width "How the game went" timeline (150 px graph, shaded book and endgame, phase labels, critical
  moments as keyboard-reachable buttons); Explanations and game details/tags/notes in a lower grid.
- Pure helpers in `web/src/reviewmath.ts` (next mistake, phase bands, chip counts).
- Insights (`insights.ts`): one summary sentence instead of the 4 tiles, labelled filters, a ranked
  "What costs you the most" list (bar relative to the top row, tactic bars split allowed/missed, one
  practice button per row, lesson as a link). Each row states its own unit: tactics "x a game", phases
  "+x errors a game", openings "low score" (their backend score is a shortfall, not a per-game count).
- Today (`today.ts`): checklist with a progress ring for puzzles, 7-day strip + streak in the header,
  one-line "what the plan is working on", plain numbers + sparklines on the right (the 12-week grid stays
  on Progress).
- **Board look** (`web/src/boardlook.ts`, sidebar button + Ctrl+K): 5 board colour schemes (Slate default,
  follows the theme) and 6 piece sets (Classic/cburnett default, plus merida, chessnut, fantasy, spatial,
  mpchess from lichess, all GPL-compatible; 60 SVGs in `web/public/pieces/`, scanned before copying,
  licenses in `web/public/pieces/LICENSES.md` and DEPENDENCIES.md). Saved in localStorage.

## Test results

- `uv run ruff check chezz tests scripts`: all checks passed.
- `uv run pytest`: 119 passed (Stockfish 19 installed, so engine tests ran), on python-chess 2.0.0 and 1.11.2.
  After the label fixes: 138 passed (19 new: `test_review.py` cp loss, lost mates, decided-position
  text; `test_move_labels.py` book transpositions, Progress tag share). ruff clean; typecheck clean,
  `npm test` 21 passed, build OK.
  After puzzle explanations: 141 passed (3 new explanation tests; the Stockfish own-puzzle test also checks
  the explanation and the move you played). typecheck clean, `npm test` 21 passed, build OK.
- `npm run typecheck`: clean. `npm test`: 21 passed (solver 6, reviewmath 10, boardlook 5). `npm run build`: OK.
- In the browser (Edge headless via DevTools protocol, real-data copy on port 8799, 1440x900 and 900 px,
  light and dark): review, Insights, Today and the Board look dialog checked by screenshot. `N` from 15...Be6
  cycled 19.d5 → 24.Re6 → 25.bxa4 → 26.Rfe1 → 27.g3 → 28.f4 → 7.Nf3 (wraps; your moves only); choosing
  Brown + Fantasy in the dialog changed the main board live and persisted. Fixed on the way: overlapping
  phase labels, a `.today` class clash in the week strip, the Slate swatch taking the chosen scheme's
  colours, narrow-width header and rail layout.

## Measured

### Book labels on the real database (41 games, copy of data/chezz.db)

| Phase | Your moves | Errors before | Errors after | Book moves | Errors / 100 moves before → after |
|---|---|---|---|---|---|
| Opening | 485 | 125 | 122 | 84 | 25.8 → 25.2 |
| Middlegame | 464 | 85 | 85 | 0 | 18.3 → 18.3 |
| Endgame | 352 | 22 | 22 | 0 | 6.2 → 6.2 |

Book moves were not what made "Opening play" a weakness: almost all opening errors come after leaving theory.
Migration v0 → v6 and the backup worked on this copy; the re-tag took under a second.

### Analysis speed

Command: `uv run python scripts/bench_analysis.py --depth 16 --cost-games 4`

- Commit: a764c0e + uncommitted changes (this work)
- CPU: 11th Gen Intel Core i5-11300H @ 3.10 GHz, 4 cores / 8 logical
- Engine: Stockfish 19 (winget build, x86-64 universal); Python 3.12.10, python-chess 2.0.0, Windows 11
- Depth 16, hash 256 MB per engine, 14 sample games (671 positions), second-best search on

| Workers x threads | Wall time (s) | Positions/s | Speed-up |
|---|---|---|---|
| 1 x 2 (old layout) | 255.3 | 2.6 | 1.00x |
| **4 x 1 (new default)** | **63.3** | **10.6** | **4.04x** |
| 2 x 2 | 138.5 | 4.8 | 1.84x |
| 4 x 2 | 129.6 | 5.2 | 1.97x |
| 8 x 1 | 68.6 | 9.8 | 3.72x |

At a fixed depth, extra threads per engine buy almost nothing, and hyperthreads don't help (8 x 1 < 4 x 1).
Defaults are now `threads = 1`, `workers = 0` (auto = cores / threads, capped at 4) → 4 x 1 here.

Only-move search cost (1 engine x 1 thread, 161 positions): best line only 36.0 s; plus a second-best search where
the best move was played 42.4 s (+18%, what ships); MultiPV 2 everywhere 69.4 s (+93%; +155% in an
earlier 82-position run). Against the old code (1 x 2, no second-best search, estimated 255.3 / 1.18 ≈ 216 s),
the new default is about 3.4x faster while also finding only moves.

- `docs/screenshots/{review,today,insights}.png` replaced: made from the bundled sample games
  (`samples/games.pgn`, user SamplePlayer, depth 16), not your own data, so no real names are in the repo.
- Re-check of the full tree after the interface work (a764c0e + uncommitted): ruff clean, `uv run pytest` 119 passed
  in 50.74 s, typecheck clean, `npm test` 21 passed, `npm run build` OK.

## In progress

- Nothing open. Mockups (https://claude.ai/artifact/S7GmUypokEgspxNpXyab6t) are built and saved in the working
  tree (uncommitted). Session paused 2026-12-13 at the user's request.

## Blockers

None. Note: the existing local `config.toml` still says `threads = 2`, which gives 4 x 2 (1.97x) instead of
4 x 1 (4.04x). Change it to `threads = 1` to get the faster setting.

## Next actions

1. Review the diff (backend + interface); commit when approved. A light-theme or 900 px look at the app is
   a quick sanity check: `uv run python -m chezz --browser`.
2. Push so CI runs for the first time.
3. Optional: AI explanations for puzzles through the existing export/import batch.
4. Later (item 4 of the review): local LLM explanations, Maia opponents, learned tactic tagging, import by username.
