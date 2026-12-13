import { describe, expect, it, vi } from 'vitest';

// The dialog's board needs a DOM; only the pure parts are tested here.
vi.mock('@lichess-org/chessground', () => ({ Chessground: vi.fn() }));
vi.mock('./playboard', () => ({ destroyBoard: vi.fn() }));

const { BOARDS, PIECE_SETS, lookCss, validBoard, validPieces } = await import('./boardlook');

describe('stored values', () => {
  it('keeps known ids', () => {
    expect(validBoard('green')).toBe('green');
    expect(validPieces('merida')).toBe('merida');
  });
  it('falls back to the original look for missing or unknown values', () => {
    expect(validBoard(null)).toBe('slate');
    expect(validBoard('purple')).toBe('slate');
    expect(validPieces('')).toBe('cburnett');
    expect(validPieces('../../etc')).toBe('cburnett');
  });
});

describe('lookCss', () => {
  const css = lookCss();
  it('has a rule for every piece of every bundled set, but not for the built-in one', () => {
    const extra = PIECE_SETS.filter((p) => p.id !== 'cburnett');
    for (const p of extra) expect(css.match(new RegExp(`html\\[data-pieces="${p.id}"\\] \\.cg-wrap piece\\.`, 'g'))).toHaveLength(12);
    expect(css).toContain('piece.knight.black{background-image:url("pieces/merida/bN.svg")}');
    expect(css).not.toContain('data-pieces="cburnett"');
  });
  it('sets the square colours for every scheme except the theme-following one', () => {
    for (const b of BOARDS.filter((x) => x.light)) expect(css).toContain(`html[data-board="${b.id}"]{--sq-light:${b.light};--sq-dark:${b.dark}}`);
    expect(css).not.toContain('data-board="slate"');
  });
  it('gives every option an icon', () => {
    for (const p of PIECE_SETS) expect(css).toContain(`.look-piece[data-set="${p.id}"]{background-image:url("pieces/${p.id}/wN.svg")}`);
  });
});
