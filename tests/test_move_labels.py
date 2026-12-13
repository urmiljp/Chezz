"""Book moves, only moves, missed chances, the coach prompt's rating, and own-puzzle ratings (no Stockfish)."""
import io

import chess
import chess.pgn

from chezz import analysis, db, ingest, openings, plan, puzzles, review, tactics, weakness


def store(con, pgn: str, wins: list[float], engine_best: dict[int, str] | None = None,
          second: dict[int, float] | None = None) -> int:
    """Import a game and a finished run with the given White-POV win% per position. The engine's best move
    is the move played unless engine_best names another for that position (by ply)."""
    gid = ingest.import_pgn(con, pgn, ["SamplePlayer"]).ids[0]
    game = chess.pgn.read_game(io.StringIO(pgn))
    board = game.board()
    fens, moves = [board.fen()], []
    for node in game.mainline():
        moves.append((node.move.uci(), board.san(node.move)))
        board.push(node.move)
        fens.append(board.fen())
    evals = []
    for ply, win in enumerate(wins):
        best = (engine_best or {}).get(ply) or (moves[ply][0] if ply < len(moves) else None)
        evals.append({"cp": None, "mate": None, "win": win, "best": best, "pv": [best] if best else [],
                      "second": (second or {}).get(ply)})
    run_id = con.execute("INSERT INTO analysis_runs (game_id, depth, status) VALUES (?, 10, 'done')", (gid,)).lastrowid
    rows = analysis.build_rows(fens, moves, evals, [None] * len(moves), None)
    cols = list(rows[0])
    con.executemany(f"INSERT INTO move_evals (run_id, {', '.join(cols)}) VALUES (?, {', '.join('?' * len(cols))})",
                    [(run_id, *r.values()) for r in rows])
    con.commit()
    tactics.tag_run(con, run_id)
    return gid


def head(white="opp", black="SamplePlayer") -> str:
    return f'[White "{white}"]\n[Black "{black}"]\n[Result "*"]\n\n'


def test_book_moves_stop_at_first_move_out_of_book(con):
    openings.load_eco(con)
    # 1.e4 c5 2.Nf3 d6 is Sicilian theory; 3.a4 is not, and 3...a5 stays out of book even if it were known.
    gid = store(con, head() + "1. e4 c5 2. Nf3 d6 3. a4 a5 *", [50, 50, 50, 50, 50, 44, 50],
                engine_best={4: "d2d4"})
    r = analysis.load_review(con, gid)
    assert [m["classification"] for m in r["moves"]] == ["book", "book", "book", "book", "inaccuracy", "best"]
    assert r["run"]["counts"]["white"]["book"] == 2 and r["run"]["counts"]["black"]["book"] == 2
    assert "book move" in r["moves"][0]["explanation"]
    # Book moves are never errors, so they don't feed the weakness profile.
    assert tactics.book_plies(con, con.execute("SELECT * FROM move_evals ORDER BY ply").fetchall()) == {1, 2, 3, 4}
    # Nor do they count as moves in its rates: of Black's 1...c5 2...d6 3...a5 only 3...a5 is counted.
    p = weakness.profile(con)
    assert p["summary"]["moves"] == 1 and p["phases"][0]["moves"] == 1


def test_book_follows_transpositions(con):
    # 1.Nf3 Nc6 2.e4 e5 3.d4 is the Scotch Game by transposition (game 36); 2.e4 is not a listed book move
    # from the Nf3 Nc6 position, but every position reached is a named one, as the Openings page counts it.
    openings.load_eco(con)
    gid = store(con, head() + "1. Nf3 Nc6 2. e4 e5 3. d4 a5 *", [50] * 7)
    assert [m["classification"] for m in analysis.load_review(con, gid)["moves"]][:5] == ["book"] * 5
    pgn = con.execute("SELECT pgn FROM games WHERE id = ?", (gid,)).fetchone()[0]
    assert openings.deviations(con, pgn, "black")["left_book"]["ply"] == 6


def test_progress_tag_share_counts_moves_not_ply_numbers(con):
    # Two games in one month, each with a fork on its ply 2: that is 2 fork moves out of 2 errors, not 1.
    for moves in ("1. e4 e5 *", "1. d4 d5 *"):
        store(con, '[Date "2026.11.05"]\n' + head() + moves, [50, 50, 50])
    for run_id in (r[0] for r in con.execute("SELECT id FROM analysis_runs")):
        con.execute("UPDATE move_evals SET classification = 'blunder' WHERE run_id = ? AND ply = 2", (run_id,))
        con.execute("INSERT INTO move_tags (run_id, ply, tag, kind) VALUES (?, 2, 'fork', 'allowed')", (run_id,))
    con.commit()
    month = plan.progress(con)["weakness_months"][0]
    assert month["errors"] == 2 and month["shares"]["fork"] == 100.0


def test_no_book_without_the_standard_start(con):
    openings.load_eco(con)
    fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"
    gid = store(con, f'[FEN "{fen}"]\n[SetUp "1"]\n' + head() + "1. e4 Kd7 *", [90, 90, 90])
    assert [m["classification"] for m in analysis.load_review(con, gid)["moves"]] == ["best", "best"]


def test_is_only_move():
    assert review.is_only_move("e2e4", "e2e4", 60, 40, "white")
    assert not review.is_only_move("e2e4", "e2e4", 60, 50, "white")  # second best only 10% worse
    assert not review.is_only_move("d2d4", "e2e4", 60, 40, "white")  # not the engine's move
    assert not review.is_only_move("e2e4", "e2e4", 60, None, "white")  # analysed before MultiPV
    assert review.is_only_move("e7e5", "e7e5", 40, 60, "black")  # Black's view: 60% vs 40%


def test_only_move_and_missed_chance_in_review(con):
    # 3...Nd4?? (Black blunders, White 50% -> 80%), then 4.Nxd4?? gives it back (80% -> 50%): a missed chance.
    # 4...exd4 is the only move holding the balance (second-best line drops Black to 30%).
    gid = store(con, head("SamplePlayer", "opp") + "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxd4 exd4 *",
                [50, 50, 50, 50, 50, 50, 80, 50, 50],
                engine_best={5: "g8f6", 6: "f3e5"}, second={7: 70})
    moves = analysis.load_review(con, gid)["moves"]
    nd4, nxd4, exd4 = moves[5], moves[6], moves[7]
    assert nd4["classification"] == "blunder" and not nd4["missed_chance"]
    assert nxd4["classification"] == "blunder" and nxd4["missed_chance"] and nxd4["is_user"]
    assert "let them off the hook" in nxd4["explanation"]
    assert exd4["only_move"] and "only move" in exd4["explanation"]
    run = analysis.load_review(con, gid)["run"]
    assert run["only_moves"] == {"white": 0, "black": 1} and run["missed_chances"] == {"white": 1, "black": 0}


def test_prompt_uses_the_players_rating():
    assert analysis._audience([{"user_color": "white", "white_elo": 1480, "black_elo": 1600}]) == \
        "a club player rated about 1480"
    two = [{"user_color": "white", "white_elo": 1480, "black_elo": None},
           {"user_color": "black", "white_elo": 2000, "black_elo": 1520}]
    assert analysis._audience(two) == "a club player rated about 1500"
    assert analysis._audience([{"user_color": "white", "white_elo": None, "black_elo": 1500}]) == "a club player"
    assert analysis._audience([{"user_color": None, "white_elo": 1500, "black_elo": 1500}]) == "a club player"


def test_prompt_text_has_no_fixed_rating(con):
    gid = store(con, '[WhiteElo "1650"]\n' + head("SamplePlayer", "opp") + "1. e4 e5 2. Qh5 Ke7 *",
                [50, 50, 50, 50, 80], engine_best={3: "b8c6"})
    text, _ = analysis.llm_batch(con, con.execute("SELECT * FROM games WHERE id = ?", (gid,)).fetchone())
    assert "rated about 1650" in text and "1200" not in text


def test_own_puzzle_rating_learns_and_player_rating_stays(con):
    db.kv_set(con, "puzzle_rating", 1400)
    pid = con.execute("INSERT INTO puzzles (source, source_id, fen, moves, rating) "
                      "VALUES ('own', 'g:1', ?, 'a8a7 b5c7', 1400)", (chess.STARTING_FEN,)).lastrowid
    out = puzzles.record_attempt(con, pid, solved=True, hints=0, seconds=5)
    assert not out["rated"] and puzzles.player_rating(con)[0] == 1400
    easier = con.execute("SELECT rating FROM puzzles WHERE id = ?", (pid,)).fetchone()[0]
    assert easier < 1400
    puzzles.record_attempt(con, pid, solved=False, hints=0, seconds=5)
    assert con.execute("SELECT rating FROM puzzles WHERE id = ?", (pid,)).fetchone()[0] > easier
