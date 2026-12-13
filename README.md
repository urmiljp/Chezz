<p align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="Chezz logo">
</p>

<h1 align="center">Chezz</h1>

<p align="center">
  <b>Free, offline chess coaching built from your own games.</b><br>
  Engine game review, a weakness profile, puzzles from your own mistakes, lessons, opening drills
  and practice against Stockfish. Runs on your computer, needs no account, sends nothing anywhere.
</p>

<p align="center">
  <img src="docs/screenshots/review.png" alt="Game review with eval graph and move classifications" width="900">
</p>

---

## Contents

- [What Chezz does](#what-chezz-does)
- [Requirements](#requirements)
- [Installation](#installation): [Windows](#windows) · [Linux](#linux) · [macOS](#macos)
- [First-time setup](#first-time-setup)
- [Getting your games](#getting-your-games)
- [Optional: the Lichess puzzle database](#optional-the-lichess-puzzle-database)
- [How to use Chezz](#how-to-use-chezz)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Configuration reference](#configuration-reference)
- [Your data, backups and updates](#your-data-backups-and-updates)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)
- [Resources and credits](#resources-and-credits)
- [License](#license)

---

## What Chezz does

| | |
|---|---|
| **Today's plan** | Every day: 5 puzzles, 1 lesson and 1 game to review, chosen from your weakest areas. Streak and rating trend at a glance. |
| **Library** | Import PGN files from chess.com, lichess or anywhere else. Duplicates are skipped. Filter by date, colour, result, opening, time control and your own tags; star games and write notes. |
| **Game review** | Stockfish checks every move and labels it *Book*, *Best*, *Good*, *Inaccuracy*, *Mistake* or *Blunder*, and points out *only moves* and *missed chances*. You get an accuracy score per side, an eval graph with clickable critical moments, the engine's best line, plain-English explanations, and warnings when you were low on the clock. |
| **Insights** | Your weakness profile across all games: which game phase, which tactic (hanging pieces, forks, pins, skewers, back-rank, discovered attacks, missed mates), which openings and how time pressure costs you. |
| **Puzzles** | Puzzles made from your own blunders, plus (optionally) millions of rated puzzles from the free Lichess database. Hints, retries, solution playback, a "Why it works" explanation after every puzzle, a personal puzzle rating, and failed puzzles come back on a spaced-repetition schedule. |
| **Lessons** | 32 short lessons on core tactics, basic mates, opening principles, key endgames and popular openings. Each has an explanation, interactive examples and a 10-puzzle drill. Lessons that match your weaknesses are recommended. |
| **Openings** | Builds a repertoire from the openings you actually play, drills it with spaced repetition, and shows the exact move where you left your repertoire or opening theory in past games. |
| **Play** | Play full games against Stockfish from about 600 to 3000 Elo. Finished games go straight into the library and are queued for review. Practise standard endgames (king and pawn, Lucena, Philidor, basic mates). |
| **Progress** | Accuracy, blunders per game, puzzle rating and how your weaknesses change over time. |

**Private by design:** no account, no telemetry, no internet connection needed while running.
Everything is stored in a single SQLite file on your machine.

<p align="center">
  <img src="docs/screenshots/today.png" alt="Today's plan" width="440">
  <img src="docs/screenshots/insights.png" alt="Weakness profile" width="440">
</p>

---

## Requirements

| What | Version | Why |
|---|---|---|
| **Python** | 3.11 or newer (3.12 recommended) | Runs the app |
| **Node.js** | 18 or newer | Builds the interface once, on first start. Not needed when using a [release zip](#option-b-release-zip-no-nodejs-needed) |
| **Stockfish** | any recent version (16+) | The chess engine behind reviews, puzzles and play |
| **Git** | any | To download the code (optional, you can also download a ZIP) |

Disk: a few hundred MB for dependencies, plus a few hundred more if you import the Lichess puzzle database.
The app itself is light; analysis uses as many CPU threads as you allow in the config.

Every package Chezz uses, with versions and licenses, is listed in [DEPENDENCIES.md](DEPENDENCIES.md).

---

## Installation

Chezz runs in its own desktop window. If a native window can't be opened, it opens in your
default web browser instead. Either way it is only reachable from your own computer.

### Windows

1. **Install Python.** Download it from [python.org/downloads](https://www.python.org/downloads/).
   In the installer, tick **"Add python.exe to PATH"**. The default options include the `py` launcher, which Chezz uses.
2. **Install Node.js.** Download the LTS version from [nodejs.org](https://nodejs.org/).
3. **Install Stockfish.** Open *PowerShell* and run:
   ```powershell
   winget install Stockfish.Stockfish
   ```
   Chezz finds the winget install automatically. Alternatively, download Stockfish from
   [stockfishchess.org/download](https://stockfishchess.org/download/) and unzip it into a folder
   named `engine` inside the Chezz folder.
4. **Get Chezz:**
   ```powershell
   git clone https://github.com/urmiljp/Chezz.git
   cd Chezz
   ```
   Without Git: click **Code → Download ZIP** on GitHub and extract it.
5. **Start it:** double-click `run.bat`, or run `.\run.bat` in a terminal.

The first start takes a few minutes. It creates a private Python environment in `.venv`,
installs dependencies and builds the interface. Later starts take a couple of seconds and work offline.

> Windows 10/11 already include the Microsoft Edge WebView2 runtime that the desktop window uses.
> If the window doesn't appear, install WebView2 from Microsoft, or run `run.bat --browser`.

### Linux

**1. Install system packages.** These include the GTK bindings for the native window.

Debian 12+ / Ubuntu 24.04+ / Linux Mint 22+:
```bash
sudo apt install git python3 python3-venv python3-gi gir1.2-webkit2-4.1 stockfish nodejs npm
```

Fedora:
```bash
sudo dnf install git python3 python3-gobject webkit2gtk4.1 stockfish nodejs npm
```

Arch / Manjaro:
```bash
sudo pacman -S git python python-gobject webkit2gtk-4.1 stockfish nodejs npm
```

**2. Get Chezz and start it:**
```bash
git clone https://github.com/urmiljp/Chezz.git
cd Chezz
./run.sh
```

The first start creates `.venv`, installs dependencies and builds the interface (a few minutes).
After that, `./run.sh` starts in seconds and works offline.

Notes for Linux:
- Debian and Ubuntu install Stockfish to `/usr/games/stockfish`. Chezz finds it there automatically.
- The native window uses your distribution's GTK and WebKit (`python3-gi`, `gir1.2-webkit2-4.1`).
  Without them, Chezz still works and simply opens in your browser.
- Older releases such as **Ubuntu 22.04** ship Python 3.10 and Node 12, which are too old.
  Install Python 3.11+ (for example from the *deadsnakes* PPA, with `python3.11-venv`) and Node 18+
  (from [nodejs.org](https://nodejs.org/) or `nvm`). The distribution's GTK bindings only work with
  its own Python, so on 22.04 Chezz will open in the browser.
- Want a menu entry? Create `~/.local/share/applications/chezz.desktop`:
  ```ini
  [Desktop Entry]
  Type=Application
  Name=Chezz
  Exec=/path/to/chezz/run.sh
  Icon=/path/to/chezz/assets/icon.png
  Terminal=false
  Categories=Game;BoardGame;Education;
  ```

### macOS

Not tested yet, but it should work the same way as Linux:
```bash
brew install python node stockfish git
git clone https://github.com/urmiljp/Chezz.git && cd Chezz && ./run.sh
```

### Option B: release zip (no Node.js needed)

If the project's **Releases** page has a `chezz-<version>.zip`, download it and extract it. It
includes the built interface, so you only need Python and Stockfish. Then run `run.bat` (Windows) or `./run.sh` (Linux/macOS).

---

## First-time setup

On first start, Chezz creates **`config.toml`** next to `run.bat` / `run.sh` (copied from
`config.example.toml`). Open it in any text editor and set **your username**:

```toml
username = "your_chesscom_name"
# Different names on chess.com and lichess? Use a list:
# username = ["your_chesscom_name", "your_lichess_name"]
```

Chezz uses this to know which side you played in each game. Without it, games still import, but
reviews, insights and the daily plan can't tell your moves from your opponent's. Restart Chezz
after editing the config.

If the Library page says *Stockfish not found*, set the engine path:

```toml
[engine]
path = "C:/tools/stockfish/stockfish-windows-x86-64-avx2.exe"   # Windows: use forward slashes
# path = "/usr/games/stockfish"                                  # Linux
```

All other options are explained in the [configuration reference](#configuration-reference).

---

## Getting your games

Chezz imports standard **PGN** files, and one file can hold many games. Clock times (`%clk`) are
kept, so Chezz can flag moves played in time trouble.

**chess.com**
1. Open [chess.com/games/archive](https://www.chess.com/games/archive) (Profile → Games → Archive).
2. Tick the games you want (the checkbox in the header selects the whole page).
3. Click **Download** to get a `.pgn` file.

**lichess**
- Open this address in your browser, with your username filled in. It downloads all your games, including clock times:
  ```
  https://lichess.org/api/games/user/YOUR_USERNAME?clocks=true
  ```
- To limit it to recent games, add `&max=200`.

**Import into Chezz:** **Library → Import PGN**, then pick the file or paste the PGN text. Then
click **Analyze all** to queue every new game for Stockfish. Analysis runs in the background, and
you can keep using the app while it works.

> Just want to look around first? On the empty Library page, click **Try sample games**.

---

## Optional: the Lichess puzzle database

Out of the box, puzzles come from **your own blunders**. For a much larger, rated set, add the
free Lichess puzzle database (millions of puzzles, CC0 public domain):

1. Download **`lichess_db_puzzle.csv.zst`** from [database.lichess.org](https://database.lichess.org/#puzzles).
2. Put it in your **Downloads** folder or Chezz's `data/` folder.
3. Open **Puzzles** in Chezz. If the file was found, click **Import**. Otherwise click
   **Choose file…** (or paste the path) and then **Import**. The import runs in the background and takes a few minutes.

Chezz keeps only well-rated, often-played puzzles, indexed by rating and theme, in
`data/lichess_puzzles.db`. You can delete the downloaded `.zst` file afterwards.

---

## How to use Chezz

A good daily routine: open **Today**, do the five puzzles, the lesson and the game review. That
takes 15–30 minutes, and everything in it is chosen from your own mistakes.

### Today
A checklist for the day (puzzles, a lesson, a game to review), your last 7 days of activity and
streak, and your puzzle rating and accuracy trends. It is regenerated each day from your latest
weakness profile; the line under the checklist names the weakness the plan is working on.

### Library
- **Import PGN** (or press `I`), **Analyze all**, and search (`/`) by player, opening, event or notes.
- Filter by date, colour, result, opening, time control, tag, or starred games.
- Open a game to star it (`S`), add tags and notes, or delete it.
- **Back up** saves a copy of the database. **Export PGN** writes every game to one file (see [your data](#your-data-backups-and-updates)).

### Game review
- The header shows your accuracy and your opponent's. Under it, chips count your moves by label
  (Book, Only move, Best, Good, Inaccuracy, Mistake, Blunder, Missed chance, Time trouble); click a
  chip to jump to the next such move.
- Next to the board, the coach card explains the current move: its label, the evaluation before and
  after, the engine's line (**Show the better move** puts its first move on the board) and
  **Next mistake** (`N`), which jumps to your next mistake or blunder. The move list sits below it.
- **How the game went:** the eval graph across the full width, with the book moves and the endgame
  shaded, and the mistakes and blunders of both sides as buttons underneath (yours solid, your
  opponent's dashed).
- Step through moves with the arrow keys and click the eval graph to jump to any moment.
- Each of your moves is labelled by how much it changed your winning chances:

  | Label | Winning chances lost | or, in a decided position, evaluation lost |
  |---|---|---|
  | Book | not graded: every position so far is known opening theory (other move orders count) | |
  | Best | the engine's move, or within 1% of it | |
  | Good | less than 5% | |
  | Inaccuracy | 5 to 10% | 2 pawns or more |
  | Mistake | 10 to 15% | 4 pawns or more |
  | Blunder | 15% or more | 7 pawns or more |

  The second column matters once one side is about 7 pawns ahead: winning chances hardly move
  then, so a hung queen in a lost (or won) position would otherwise look like a good move. The harsher of
  the two applies. Throwing away a forced mate is at least a mistake (mate in 3 or fewer) or an
  inaccuracy (a longer mate).

- **Only move:** you found the engine's move when every other move was at least 15% worse.
- **Missed chance:** your opponent had just made a mistake or blunder, and your reply gave the advantage back.
- **Accuracy** (0 to 100) is computed per side from those win-chance changes, similar to the scores on popular chess sites.
- **Critical moments** are marked on the graph and listed under it. A clock icon means the move was played under time pressure.
- **Re-run analysis** any time, for example after raising `depth` in the config. Chezz always shows the latest run.

**AI explanations (optional):** the built-in explanations are generated from engine data. For
richer coaching, go to the **Explanations** card and export **Key moments** or the **Whole game**
to get a ready-made prompt. Paste it into any AI chat assistant, copy its whole reply, and use
**Import reply** to bring the explanations back into the review. No API key is needed, and you choose what to share.

To do many games at once, use **Library → Explain with AI**. It exports every analysed game that
has no coach summary yet (matching the current filters, or just the newest few), split into files of
a few games each so every file fits in one chat message. Paste each file into an AI chat, then use
**Import replies** to bring all the replies back in one go: paste them together or choose the saved
reply files. A game counts as explained once its summary is imported, so the next export only
includes games you haven't done yet.

### Insights
Your weakness profile across all analysed games, or a filtered subset (colour, time control, games
from a date). One sentence sums up your accuracy and error rate, then **What costs you the most**
ranks your weaknesses: tactics by how often they cost you a game (the bar is split into allowed and
missed), game phases by the errors above your usual rate, and openings where you score under 40%.
Each row has one practice button and the matching lesson. Below are the details by tactic, game
phase, time pressure and opening. Book moves are left out of every rate: they are memorised theory,
and counting them would make your opening play look better than it is. This profile drives the daily
plan and the lesson recommendations.

### Board look
The board button at the bottom of the sidebar (or **Board look** in `Ctrl` + `K`) changes the board
colours (Slate, the default, follows the light/dark theme; Brown, Green, Blue, Grey) and the piece set
(Classic, the default, plus Merida, Chessnut, Fantasy, Spatial and MPChess). The choice is saved on
this computer and applies to every board in the app.

### Puzzles
- Modes: **Mixed**, **Today's plan** (your weak themes), **My mistakes** (puzzles from your own games), **Review** (failed puzzles that are due again). You can also filter by a single theme.
- Make moves on the board. `H` gives a hint, `Z` takes back a move, `N` goes to the next puzzle.
- Your **puzzle rating** goes up and down with each attempt (Glicko-style). Failed puzzles return on a spaced-repetition schedule until you solve them reliably.
- When a puzzle ends (solved, missed, or **Show solution**), a **Why it works** card explains the
  solution move by move: what each move attacks or wins (forks, pins, skewers, discovered attacks,
  checks, undefended pieces), the opponent's replies, what the line wins in the end, and a one-line
  definition of each theme in the puzzle. It is worked out from the position itself, so it needs no
  engine or internet.
- Puzzles made from your own games also show the move you played instead and how the evaluation
  changed, and link back to that moment in the game.

### Lessons
32 short lessons, each with one screen of explanation, interactive examples, then a 10-puzzle drill on the same theme:
- **Tactics:** hanging pieces, forks, pins and skewers, discovered attacks
- **Checkmates:** back-rank and basic mates
- **Opening principles:** the center, development, king safety
- **Endgames:** opposition, the rule of the square, Lucena, Philidor
- **Openings:** 8 for White and 12 for Black (Italian, Ruy Lopez, London, Sicilian, French, Caro-Kann and more). Each can add its main line to your repertoire.

### Openings
- **Build my repertoire** creates a repertoire from your own games (for White and for Black). Edit it move by move on the **Repertoire** tab.
- **Drill** asks you to play your repertoire move in each position, with spaced repetition.
- **Where you left book** lists recent games and the first move where you (or your opponent) left opening theory or your repertoire.

### Play
- **Full game:** choose your colour and the engine's strength (about 600 to 3000 Elo). The finished game is saved to the library and queued for review.
- **Endgames:** practise standard positions such as king and pawn, Lucena, Philidor, and mating with queen or rook against a full-strength engine.

### Progress
Charts of accuracy, blunders per game, puzzle rating, and how much each weakness contributes over time.

---

## Keyboard shortcuts

Press `?` anywhere in the app to see this list.

| Key | Action |
|---|---|
| `Ctrl` + `K` | Search pages, games and lessons |
| `1` – `8` | Jump to a section (Today, Library, Insights, Puzzles, Lessons, Openings, Play, Progress) |
| `←` `→` | Step through moves |
| `↑` `↓` | First / last move |
| `F` | Flip the board |
| `S` | Star the game |
| `Z` | Undo a puzzle move |
| `H` | Puzzle hint |
| `N` | Next puzzle; in a game review, your next mistake |
| `/` | Search the library |
| `I` | Import PGN (library) |

---

## Configuration reference

`config.toml` (created on first start from `config.example.toml`). Restart Chezz after changes.

| Setting | Default | Meaning |
|---|---|---|
| `username` | `""` | Your username, or a list of names. Decides which side is "you". |
| `[engine] path` | `""` | Stockfish binary. Empty = auto-detect (PATH, `./engine/`, `/usr/games`, winget). |
| `[engine] threads` | `1` | CPU threads per analysis engine. Keep 1: several one-thread engines analyse faster than fewer multi-thread ones. |
| `[engine] workers` | `0` | Games analysed at the same time, one engine each. `0` = auto: cores ÷ `threads`, at most 4. |
| `[engine] hash` | `256` | Engine memory in MB, per engine (so `workers` × `hash` in total). |
| `[engine] depth` | `16` | Search depth per move. 14 is quick; 18–20 is stronger and slower. |
| `[engine] movetime_ms` | `0` | If above 0, think a fixed time per move instead of using `depth`. |
| `[app] port` | `8765` | Local port for the app. Change it if another program uses 8765. |
| `[app] data_dir` | `"data"` | Where your database lives (relative to the config file, or an absolute path). |

Command-line options (they work with `run.bat` and `run.sh` too):

```
--browser       open in your web browser instead of a desktop window
--server-only   start without opening any window (then visit http://127.0.0.1:8765)
--port N        use another port for this run
```

To keep the config somewhere else, set the environment variable `CHEZZ_CONFIG=/path/to/config.toml`.

---

## Your data, backups and updates

Everything lives in the `data/` folder:

| Path | Contents |
|---|---|
| `data/chezz.db` | Your games, analyses, puzzles, progress, repertoire (SQLite) |
| `data/lichess_puzzles.db` | Imported Lichess puzzles (optional) |
| `data/backups/` | Copies made by **Library → Back up**, and an automatic copy before an update changes the database |
| `data/exports/` | PGN exports and AI-explanation batches |
| `data/webview/` | Window settings (theme, play preferences) |

- **Back up:** **Library → Back up** makes a consistent copy even while Chezz is running.
  Or close Chezz and copy the whole `data/` folder.
- **Move to another computer:** copy `data/` and `config.toml` into the new Chezz folder.
- **Update Chezz:** `git pull`, then start it as usual. Dependencies and the interface rebuild automatically when needed. Your `data/` and `config.toml` are never touched by updates.
- **Start over:** close Chezz and delete `data/chezz.db` (keep `lichess_puzzles.db` to avoid re-importing).

---

## Troubleshooting

| Problem | Fix |
|---|---|
| *Stockfish not found* | Install Stockfish (see [Installation](#installation)) or set `[engine] path` in `config.toml`, then restart. |
| *Could not start the server on port 8765* | Chezz is already running, or another program uses the port. Close the other copy or start with `--port 8790`. |
| No desktop window opens (Linux) | Install `python3-gi` and `gir1.2-webkit2-4.1` (or your distro's equivalents), delete `.venv`, and run `./run.sh` again. Or use `./run.sh --browser`. |
| *Frontend is not built and npm was not found* | Install Node.js 18+, or use a release zip. |
| `python3 -m venv` fails (Debian/Ubuntu) | `sudo apt install python3-venv`, then run again. |
| Games import but nothing shows in Insights | Set `username` in `config.toml` to the name in your PGN files, restart, and analyse the games. |
| *Forbidden: Chezz only accepts requests from its own window* | Open Chezz at `http://127.0.0.1:<port>` or `http://localhost:<port>`. Other addresses are blocked on purpose (see [Security](#security)). |
| Something else is broken | Run from a terminal to see the error output, and open an issue with it. |

---

## For developers

**Stack:** Python (FastAPI, uvicorn, SQLite in WAL mode, python-chess) with Stockfish over UCI. The
interface is TypeScript, built with Vite: chessground for the board, chess.js for move logic, uPlot for charts. pywebview provides the desktop window.

Development uses [uv](https://docs.astral.sh/uv/); `uv.lock` pins every Python package. (Without uv:
`.venv/bin/python -m pip install -e ".[dev]"` still works, unpinned.)

```bash
uv sync                                 # one-time: the app plus pytest, httpx2 and ruff
uv run ruff check chezz tests scripts   # lint
uv run pytest                           # tests (engine tests are skipped when Stockfish isn't installed)
cd web && npm ci && npm test            # interface tests (vitest) and npm run typecheck

# time analysis settings on your machine (writes a table for docs/STATUS.md)
uv run python scripts/bench_analysis.py

# live-reloading UI: start the API, then the Vite dev server
.venv/bin/python -m chezz --server-only
cd web && npm run dev                   # open the URL Vite prints

# build a release zip (includes the built UI) into dist/
uv run python scripts/package.py
```

CI (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request: lint and tests on
Linux and Windows for Python 3.11 and 3.13 (engine tests on Linux, with Stockfish), plus the interface
type check, tests and build.

**Making a release.** The version lives in `pyproject.toml` and `web/package.json` (plus their lock files).
1. Bump both, and the lock files with them (CI installs with `uv sync --locked`, so a stale `uv.lock` fails):
   ```bash
   # edit `version` in pyproject.toml, e.g. 0.3.0, then:
   uv lock
   cd web && npm version 0.3.0 --no-git-tag-version && cd ..   # package.json + package-lock.json
   ```
2. Run the checks locally (the same as CI): `uv run ruff check chezz tests scripts`, `uv run pytest`,
   `cd web && npm run typecheck && npm test`.
3. Commit (`Release 0.3.0`) and push `main`. Wait for the **CI** workflow on GitHub (Actions tab) to pass.
4. Tag that commit and push the tag:
   ```bash
   git tag -a v0.3.0 -m "Chezz 0.3.0"
   git push origin v0.3.0
   ```
5. The **Release** workflow (`release.yml`) runs the full CI again on the tag, checks that the tag matches
   both versions, builds `chezz-0.3.0.zip` and publishes a GitHub release with it and notes generated from
   the commits. Edit the notes on the Releases page if you like.

If the Release workflow fails, nothing is published: fix the problem on `main`, then move the tag
(`git tag -d v0.3.0 && git push origin :refs/tags/v0.3.0`, and tag again). Never move a tag after its
release is out; make a new version instead.

**Database changes:** append a function to `MIGRATIONS` in `chezz/db.py`; never edit a released one.
`PRAGMA user_version` records how many have run, and the database is backed up before new ones apply.

**Project layout**

```
chezz/            Python backend
  api*.py           HTTP routes            analysis.py   engine worker pool
  review.py         classification math    tactics.py    tactic tagging heuristics
  weakness.py       weakness profile       puzzles.py    puzzles, rating, spaced repetition
  openings.py       repertoire + drills    lessons.py    lesson loading and progress
  play.py           play vs engine         ingest.py     PGN import and dedupe
web/src/          TypeScript interface (one file per page)
content/          lessons (JSON), endgame positions, ECO opening table
samples/          sample games used by tests and "Try sample games"
tests/            pytest suite
scripts/          release zip, analysis benchmark
assets/           logo and app icons
```

**Writing a lesson:** add a JSON file to `content/lessons/`. Copy an existing one as a template.
It is picked up on the next start.

### Security
Chezz runs a small web server that listens only on `127.0.0.1`. It only answers requests whose
`Host` is `127.0.0.1` or `localhost`, and only from its own page. That stops other websites open in
your browser from calling it (cross-site requests and DNS rebinding). To report a security issue,
please open a private security advisory on GitHub rather than a public issue.

---

## Resources and credits

Chezz stands on the shoulders of these free projects (full list in [DEPENDENCIES.md](DEPENDENCIES.md)):

- [Stockfish](https://stockfishchess.org/): the chess engine (GPL-3.0, installed separately)
- [python-chess](https://github.com/niklasf/python-chess): move generation, PGN and UCI (GPL-3.0)
- [chessground](https://github.com/lichess-org/chessground): the board UI from lichess (GPL-3.0)
- [chess.js](https://github.com/jhlywa/chess.js): move validation in the interface (BSD-2)
- [uPlot](https://github.com/leeoniya/uPlot): charts (MIT)
- [Lichess puzzle database](https://database.lichess.org/#puzzles) and
  [lichess chess-openings](https://github.com/lichess-org/chess-openings): puzzles and the ECO opening table (CC0)
- [FastAPI](https://fastapi.tiangolo.com/), [uvicorn](https://www.uvicorn.org/), [pywebview](https://pywebview.flowrl.com/), [Vite](https://vitejs.dev/)
- Fonts: [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk) and [Fraunces](https://fonts.google.com/specimen/Fraunces) (OFL)
- Piece sets: *cburnett* (default, bundled with chessground) and *merida*, *chessnut*, *fantasy*, *spatial*,
  *mpchess* from [lichess](https://github.com/lichess-org/lila) (authors and licenses in
  [web/public/pieces/LICENSES.md](web/public/pieces/LICENSES.md))

Learning more:
- [Lichess practice](https://lichess.org/practice) and [Lichess study](https://lichess.org/study) for free interactive lessons
- [Lichess opening explorer](https://lichess.org/analysis#explorer) to check opening theory
- [Chessprogramming wiki](https://www.chessprogramming.org/) on how engines like Stockfish work

---

## License

Chezz is free software, released under the **GNU General Public License v3.0 or later**. See
[LICENSE](LICENSE). This follows from its use of python-chess and chessground, both GPL-3.0. You may
use, study, share and modify it. If you distribute a modified version, it must stay under the same license.
