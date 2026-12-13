import type { Classification, Color, MoveReview } from './api';

export const isError = (c: Classification) => c === 'inaccuracy' || c === 'mistake' || c === 'blunder';
const isCritical = (c: Classification) => c === 'mistake' || c === 'blunder';

/** Ply of the next move after `ply` matching `pick` (by `color` if given), wrapping to the start; null if none. */
export function nextMove(moves: MoveReview[], ply: number, pick: (m: MoveReview) => boolean, color?: Color | null): number | null {
  const ok = (m: MoveReview) => pick(m) && (!color || m.color === color);
  const after = moves.find((m) => m.ply > ply && ok(m));
  return (after ?? moves.find(ok))?.ply ?? null;
}

/** Next mistake or blunder after `ply` (yours when you played the game), wrapping. */
export const nextMistake = (moves: MoveReview[], ply: number, color?: Color | null) =>
  nextMove(moves, ply, (m) => isCritical(m.classification), color);

export interface PhaseBands {
  /** Last ply that is still a book move (0 = none). */
  bookEnd: number;
  /** First ply played in the middlegame / endgame, or null if the game never got there. */
  middlegame: number | null;
  endgame: number | null;
}

/** Where the opening book ends and the phases change, for shading the eval graph. */
export function phaseBands(moves: MoveReview[]): PhaseBands {
  let bookEnd = 0;
  for (const m of moves) {
    if (m.classification !== 'book') break;
    bookEnd = m.ply;
  }
  const first = (phase: string) => moves.find((m) => m.phase === phase)?.ply ?? null;
  return { bookEnd, middlegame: first('middlegame'), endgame: first('endgame') };
}

export type ChipKind = Classification | 'only_move' | 'missed_chance' | 'time_trouble';

/** Per-colour counts for the summary chips: every class plus only moves, missed chances and time trouble. */
export function chipCounts(moves: MoveReview[], color: Color): Record<ChipKind, number> {
  const out = { book: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, only_move: 0, missed_chance: 0, time_trouble: 0 };
  for (const m of moves) {
    if (m.color !== color) continue;
    out[m.classification] += 1;
    if (m.only_move) out.only_move += 1;
    if (m.missed_chance) out.missed_chance += 1;
    if (m.time_trouble) out.time_trouble += 1;
  }
  return out;
}

/** Does a move belong to a chip (for "jump to the next one")? */
export function matchesChip(m: MoveReview, kind: ChipKind): boolean {
  if (kind === 'only_move') return m.only_move;
  if (kind === 'missed_chance') return m.missed_chance;
  if (kind === 'time_trouble') return m.time_trouble;
  return m.classification === kind;
}
