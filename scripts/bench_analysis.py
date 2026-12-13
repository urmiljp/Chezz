"""Time full analysis of the 14 sample games for several (workers, threads) settings, and the cost of the second-best search.

Usage:  uv run python scripts/bench_analysis.py [--depth 16] [--configs 1x2,4x1,2x2,4x2,8x1] [--cost-games 4]
Each config runs in a fresh temporary database with the real AnalysisWorker. Prints a markdown table to paste
into docs/STATUS.md, with the commit, CPU, core count, Stockfish version and depth.
"""
import argparse
import io
import os
import platform
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import chess
import chess.engine
import chess.pgn

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from chezz import analysis, db, ingest  # noqa: E402
from chezz.config import Config  # noqa: E402

SAMPLE = (ROOT / "samples" / "games.pgn").read_text(encoding="utf-8")


def commit() -> str:
    try:
        rev = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True)
        dirty = subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True, check=True)
        return rev.stdout.strip() + ("+uncommitted" if dirty.stdout.strip() else "")
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def cpu_name() -> str:
    if sys.platform == "win32":
        try:
            out = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"],
                                 capture_output=True, text=True, timeout=20)
            if out.stdout.strip():
                return out.stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            pass
    elif Path("/proc/cpuinfo").exists():
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    return platform.processor() or "unknown"


def run_config(engine_path: str, workers: int, threads: int, depth: int, hash_mb: int) -> tuple[float, int]:
    """Wall seconds and positions analysed for all sample games with this pool."""
    with tempfile.TemporaryDirectory() as tmp:
        cfg = Config(usernames=["SamplePlayer"], engine_path=engine_path, threads=threads, workers=workers,
                     depth=depth, hash_mb=hash_mb, data_dir=Path(tmp))
        db.init_db(cfg.db_path)
        con = db.connect(cfg.db_path)
        ingest.import_pgn(con, SAMPLE, cfg.usernames)
        con.execute("INSERT INTO analysis_runs (game_id, depth) SELECT id, ? FROM games ORDER BY id", (depth,))
        con.commit()
        worker = analysis.AnalysisWorker(cfg)
        start = time.perf_counter()
        worker.start()
        try:
            while con.execute("SELECT count(*) FROM analysis_runs WHERE status IN ('queued', 'running')").fetchone()[0]:
                time.sleep(0.05)
            elapsed = time.perf_counter() - start
        finally:
            worker.stop()
        errors = [r[0] for r in con.execute("SELECT error FROM analysis_runs WHERE status = 'error'")]
        positions = con.execute("SELECT count(*) FROM move_evals").fetchone()[0]
        con.close()
        if errors:
            raise RuntimeError(f"{len(errors)} runs failed: {sorted(set(errors))}")
        return elapsed, positions


def second_best_cost(engine_path: str, depth: int, games: int) -> tuple[float, float, float, int]:
    """Seconds over every position of the first `games` sample games (one engine, 1 thread): the best line only,
    best line + targeted second-best search (what the worker does), and MultiPV 2 everywhere."""
    positions = []  # (board, move played or None)
    stream = io.StringIO(SAMPLE)
    for _ in range(games):
        game = chess.pgn.read_game(stream)
        board = game.board()
        for move in game.mainline_moves():
            positions.append((board.copy(), move.uci()))
            board.push(move)
    limit = chess.engine.Limit(depth=depth)

    def timed(fn) -> float:
        engine = chess.engine.SimpleEngine.popen_uci(engine_path)
        engine.configure({"Threads": 1, "Hash": 64})
        start = time.perf_counter()
        for i, (b, played) in enumerate(positions):
            fn(engine, b, played, i)
        engine.quit()
        return time.perf_counter() - start

    best_only = timed(lambda e, b, played, i: analysis.evaluate(e, b, limit, game_key=i))
    targeted = timed(lambda e, b, played, i: analysis.evaluate(e, b, limit, game_key=i, played=played))
    multipv2 = timed(lambda e, b, played, i: e.analyse(b, limit, multipv=2, game=i))
    return best_only, targeted, multipv2, len(positions)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--depth", type=int, default=16)
    ap.add_argument("--hash", type=int, default=256, help="MB per engine")
    ap.add_argument("--configs", default="1x2,4x1,2x2,4x2,8x1", help="workers x threads, comma separated")
    ap.add_argument("--cost-games", type=int, default=4, help="games for the second-best search cost comparison; 0 skips it")
    args = ap.parse_args()

    engine_path = analysis.find_engine(Config())
    if not engine_path:
        sys.exit("Stockfish not found.")
    probe = chess.engine.SimpleEngine.popen_uci(engine_path)
    engine_name = probe.id.get("name", "?")
    probe.quit()

    print(f"- Commit: {commit()}")
    print(f"- CPU: {cpu_name()}, {os.cpu_count()} logical cores")
    print(f"- Engine: {engine_name} ({engine_path})")
    print(f"- Python {platform.python_version()}, python-chess {chess.__version__}, {platform.system()} {platform.release()}")
    print(f"- Depth {args.depth}, hash {args.hash} MB per engine, 14 sample games\n")
    print("| Workers x threads | Wall time (s) | Positions | Positions/s | Speed-up |")
    print("|---|---|---|---|---|")
    base = None
    for spec in filter(None, args.configs.split(",")):
        workers, threads = (int(x) for x in spec.lower().split("x"))
        elapsed, positions = run_config(engine_path, workers, threads, args.depth, args.hash)
        base = base or elapsed
        print(f"| {workers} x {threads} | {elapsed:.1f} | {positions} | {positions / elapsed:.1f} | {base / elapsed:.2f}x |",
              flush=True)
    if args.cost_games:
        one, targeted, two, n = second_best_cost(engine_path, args.depth, args.cost_games)
        print(f"\nSecond-best search cost, 1 engine x 1 thread, {n} positions: best line only {one:.1f} s, "
              f"+ second-best when the best move was played {targeted:.1f} s (+{100 * (targeted / one - 1):.0f}%), "
              f"MultiPV 2 everywhere {two:.1f} s (+{100 * (two / one - 1):.0f}%)")

if __name__ == "__main__":
    main()
