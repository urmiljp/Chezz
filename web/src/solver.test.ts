import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Color } from './api';
import type { Chess as ChessT } from 'chess.js';
import type { PlayBoardOptions, PlayedMove } from './playboard';
import { createSolver, type Exercise, type SolverResult, type SolverState } from './solver';

// vi.mock is hoisted above the imports, so the fake board is built in vi.hoisted with its own import.
const { FakeBoard } = await vi.hoisted(async () => {
  const { Chess } = await import('chess.js');
  /** Stand-in for the chessground board: chess.js rules only, no DOM. `user(uci)` is a move made by the person. */
  class FakeBoard {
    static last: FakeBoard;
    readonly chess: ChessT;
    userColor: Color | 'none' = 'none';
    drawn: unknown[] = [];
    constructor(_el: HTMLElement, private opts: PlayBoardOptions) {
      this.chess = new Chess(opts.fen);
      FakeBoard.last = this;
    }
    get turn(): Color {
      return this.chess.turn() === 'w' ? 'white' : 'black';
    }
    play(uci: string): PlayedMove {
      const m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      return { uci, san: m.san, move: m };
    }
    user(uci: string) {
      if (this.userColor !== this.turn) throw new Error(`board does not accept a move from ${this.turn} now`);
      this.opts.onMove?.(this.play(uci));
    }
    undo() {
      return this.chess.undo();
    }
    setUser(c: Color | 'none') {
      this.userColor = c;
    }
    shapes(s: unknown[]) {
      this.drawn = s;
    }
    destroy() {}
  }
  return { FakeBoard };
});

vi.mock('./playboard', () => ({
  PlayBoard: FakeBoard,
  toKeys: (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)],
}));

// White to move: 1.Qxf7# is mate (scholar's mate pattern); a two-step line for alternation tests.
const MATE: Exercise = { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', line: ['h5f7'] };
// Lichess-style: Black's setup move first, then White solves 2 moves (1.e4, 2.Bb5) with a Black reply between.
const LINE: Exercise = {
  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1',
  setup: 'e7e5',
  line: ['e2e4', 'b8c6', 'f1b5'],
  accept: [[], ['f1c4']],
};

function run(ex: Exercise) {
  const states: SolverState[] = [];
  let result: SolverResult | null = null;
  const solver = createSolver({} as HTMLElement, ex, {
    state: (s) => states.push(s),
    complete: (r) => (result = r),
  });
  return { solver, states, board: () => FakeBoard.last, result: () => result };
}

describe('createSolver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('solves a one-move puzzle on the first try', async () => {
    const t = run(MATE);
    await vi.runAllTimersAsync();
    expect(t.solver.solverColor).toBe('white');
    t.board().user('h5f7');
    expect(t.states.at(-1)).toBe('solved');
    expect(t.result()).toMatchObject({ solved: true, mistakes: 0, hints: 0, viewedSolution: false });
  });

  it('plays the setup move, then the reply after a correct move', async () => {
    const t = run(LINE);
    await vi.runAllTimersAsync();
    expect(t.solver.solverColor).toBe('white');
    expect(t.board().chess.history()).toEqual(['e5']);
    t.board().user('e2e4');
    expect(t.states.at(-1)).toBe('correct');
    await vi.runAllTimersAsync();
    expect(t.board().chess.history()).toEqual(['e5', 'e4', 'Nc6']);
    expect(t.states.at(-1)).toBe('your-turn');
    t.board().user('f1b5');
    expect(t.result()?.solved).toBe(true);
  });

  it('counts a wrong move, lets you take it back, and the puzzle is no longer a clean solve', async () => {
    const t = run(MATE);
    await vi.runAllTimersAsync();
    t.board().user('h5e5');
    expect(t.states.at(-1)).toBe('wrong');
    t.solver.undo();
    expect(t.states.at(-1)).toBe('your-turn');
    t.board().user('h5f7');
    expect(t.states.at(-1)).toBe('done');
    expect(t.result()).toMatchObject({ solved: false, mistakes: 1 });
  });

  it('accepts a listed alternative and reports it', async () => {
    const t = run(LINE);
    await vi.runAllTimersAsync();
    t.board().user('e2e4');
    await vi.runAllTimersAsync();
    t.board().user('f1c4');
    expect(t.result()).toMatchObject({ solved: true, alternative: 'Bc4' });
  });

  it('first hint marks the piece, second hint the move; hints spoil the clean solve', async () => {
    const t = run(MATE);
    await vi.runAllTimersAsync();
    t.solver.hint();
    expect(t.board().drawn).toEqual([{ orig: 'h5', brush: 'green' }]);
    t.solver.hint();
    expect(t.board().drawn).toEqual([{ orig: 'h5', dest: 'f7', brush: 'green' }]);
    t.board().user('h5f7');
    expect(t.result()).toMatchObject({ solved: false, hints: 2 });
  });

  it('showing the solution plays out the rest of the line', async () => {
    const t = run(LINE);
    await vi.runAllTimersAsync();
    const shown = t.solver.showSolution();
    await vi.runAllTimersAsync();
    await shown;
    expect(t.board().chess.history()).toEqual(['e5', 'e4', 'Nc6', 'Bb5']);
    expect(t.result()).toMatchObject({ solved: false, viewedSolution: true });
  });
});
