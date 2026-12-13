import { Chessground } from '@lichess-org/chessground';

import { destroyBoard } from './playboard';
import { fill, h, modal } from './ui';

/** Board colour schemes. 'slate' is the original look and follows the light/dark theme (board.css). */
export const BOARDS = [
  { id: 'slate', label: 'Slate', light: '', dark: '' },
  { id: 'brown', label: 'Brown', light: '#f0d9b5', dark: '#b58863' },
  { id: 'green', label: 'Green', light: '#eeeed2', dark: '#769656' },
  { id: 'blue', label: 'Blue', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'grey', label: 'Grey', light: '#e2e2e2', dark: '#a3a3a3' },
] as const;

/** Piece sets. 'cburnett' is the original look, built into chessground's CSS; the rest ship in public/pieces/. */
export const PIECE_SETS = [
  { id: 'cburnett', label: 'Classic' },
  { id: 'merida', label: 'Merida' },
  { id: 'chessnut', label: 'Chessnut' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'spatial', label: 'Spatial' },
  { id: 'mpchess', label: 'MPChess' },
] as const;

export type BoardId = (typeof BOARDS)[number]['id'];
export type PieceSetId = (typeof PIECE_SETS)[number]['id'];

const ROLES = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N', pawn: 'P' } as const;

/** A stored value if it names a known option, else the default (a hand-edited or stale localStorage value). */
export function validBoard(v: string | null): BoardId {
  return BOARDS.some((b) => b.id === v) ? (v as BoardId) : 'slate';
}
export function validPieces(v: string | null): PieceSetId {
  return PIECE_SETS.some((p) => p.id === v) ? (v as PieceSetId) : 'cburnett';
}

/** CSS for every bundled piece set, keyed on <html data-pieces>, and for the board colours on <html data-board>. */
export function lookCss(): string {
  const pieces = PIECE_SETS.filter((p) => p.id !== 'cburnett').flatMap((p) =>
    (['white', 'black'] as const).flatMap((color) =>
      Object.entries(ROLES).map(
        ([role, letter]) =>
          `html[data-pieces="${p.id}"] .cg-wrap piece.${role}.${color}{background-image:url("pieces/${p.id}/${color[0]}${letter}.svg")}`,
      ),
    ),
  );
  // Option icons: each set's white knight (cburnett's file is bundled only for this icon).
  const icons = PIECE_SETS.map((p) => `.look-piece[data-set="${p.id}"]{background-image:url("pieces/${p.id}/wN.svg")}`);
  const boards = BOARDS.filter((b) => b.light).map(
    (b) => `html[data-board="${b.id}"]{--sq-light:${b.light};--sq-dark:${b.dark}}`,
  );
  return [...pieces, ...icons, ...boards].join('\n');
}

export function currentLook(): { board: BoardId; pieces: PieceSetId } {
  return { board: validBoard(localStorage.getItem('board')), pieces: validPieces(localStorage.getItem('pieces')) };
}

function apply(look: { board: BoardId; pieces: PieceSetId }) {
  document.documentElement.dataset.board = look.board;
  document.documentElement.dataset.pieces = look.pieces;
}

/** Call once at startup: adds the look CSS and applies the saved choice. */
export function initBoardLook(): void {
  document.head.append(h('style', { id: 'board-look' }, lookCss()));
  apply(currentLook());
}

export function openBoardLook(): void {
  let look = currentLook();
  const set = (next: Partial<typeof look>) => {
    look = { ...look, ...next };
    localStorage.setItem('board', look.board);
    localStorage.setItem('pieces', look.pieces);
    apply(look);
    paint();
  };

  const preview = h('div', { class: 'look-preview' });
  const boards = h('div', { class: 'look-options', role: 'radiogroup', 'aria-label': 'Board colours' });
  const pieces = h('div', { class: 'look-options', role: 'radiogroup', 'aria-label': 'Pieces' });

  function paint() {
    fill(
      boards,
      BOARDS.map((b) =>
        h('button', {
          class: `look-option${look.board === b.id ? ' on' : ''}`, role: 'radio', 'aria-checked': String(look.board === b.id),
          onClick: () => set({ board: b.id }),
        },
        h('span', { class: `look-swatch board-${b.id}`, style: b.light ? `--sw-l:${b.light};--sw-d:${b.dark}` : '' }),
        b.label),
      ),
    );
    fill(
      pieces,
      PIECE_SETS.map((p) =>
        h('button', {
          class: `look-option${look.pieces === p.id ? ' on' : ''}`, role: 'radio', 'aria-checked': String(look.pieces === p.id),
          onClick: () => set({ pieces: p.id }),
        },
        h('span', { class: 'look-piece', 'data-set': p.id }),
        p.label),
      ),
    );
  }

  paint();
  const m = modal(
    'Board look',
    h('div', { class: 'look' },
      preview,
      h('div', { class: 'stack' },
        h('h3', {}, 'Board'), boards,
        h('h3', {}, 'Pieces'), pieces,
        h('p', { class: 'muted small' }, 'Saved on this computer. Every board in Chezz uses it.'))),
    [h('button', { class: 'btn primary', onClick: () => m.close() }, 'Done')],
    () => destroyBoard(cg),
  );
  // A real board for the preview: the position after 1.e4 e5 2.Nf3 Nc6 3.Bb5, every piece type on show.
  const cg = Chessground(preview, {
    fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R',
    viewOnly: true,
    coordinates: false,
    lastMove: ['f1', 'b5'],
  });
}
