import { describe, expect, it } from 'vitest';

import type { Classification, Color, MoveReview } from './api';
import { chipCounts, matchesChip, nextMistake, nextMove, phaseBands } from './reviewmath';

/** A move with only the fields the helpers read; the rest are filler. */
function mv(ply: number, classification: Classification, extra: Partial<MoveReview> = {}): MoveReview {
  const color: Color = ply % 2 === 1 ? 'white' : 'black';
  return {
    ply, san: 'x', uci: 'a1a2', color, classification, win_before: 50, win_after: 50, win_drop: 0, accuracy: 100,
    eval_before: '0.0', eval_after: '0.0', best_uci: null, best_san: null, best_line: [], refutation_san: null, next_best_uci: null,
    clock: null, clock_before: null, time_spent: null, time_trouble: false, fen_before: '', explanation: '', explanation_source: 'template',
    phase: 'opening', tags: [], only_move: false, missed_chance: false, ...extra,
  };
}

// 1.book 1...book 2.best 2...mistake 3.blunder 3...good 4.inaccuracy 4...blunder 5.mistake
const game = [
  mv(1, 'book'), mv(2, 'book'), mv(3, 'best', { only_move: true }), mv(4, 'mistake'),
  mv(5, 'blunder', { phase: 'middlegame', missed_chance: true }), mv(6, 'good', { phase: 'middlegame' }),
  mv(7, 'inaccuracy', { phase: 'endgame', time_trouble: true }), mv(8, 'blunder', { phase: 'endgame' }), mv(9, 'mistake', { phase: 'endgame' }),
];

describe('nextMistake', () => {
  it('finds your next mistake or blunder after the current ply, skipping inaccuracies', () => {
    expect(nextMistake(game, 0, 'white')).toBe(5);
    expect(nextMistake(game, 5, 'white')).toBe(9);
  });
  it('wraps to the first one after the last', () => {
    expect(nextMistake(game, 9, 'white')).toBe(5);
  });
  it('takes either side when you did not play the game', () => {
    expect(nextMistake(game, 0, null)).toBe(4);
    expect(nextMistake(game, 4, null)).toBe(5);
  });
  it('returns null when there are none', () => {
    expect(nextMistake([mv(1, 'best'), mv(2, 'inaccuracy')], 0, 'white')).toBeNull();
  });
});

describe('nextMove', () => {
  it('jumps by any predicate and colour', () => {
    expect(nextMove(game, 0, (m) => m.only_move, 'white')).toBe(3);
    expect(nextMove(game, 3, (m) => m.only_move, 'white')).toBe(3); // the only one wraps to itself
    expect(nextMove(game, 0, (m) => m.only_move, 'black')).toBeNull();
  });
});

describe('phaseBands', () => {
  it('ends the book at the last leading book move and finds phase starts', () => {
    expect(phaseBands(game)).toEqual({ bookEnd: 2, middlegame: 5, endgame: 7 });
  });
  it('ignores a book label after the book has ended', () => {
    expect(phaseBands([mv(1, 'best'), mv(2, 'book')]).bookEnd).toBe(0);
  });
  it('reports phases the game never reached as null', () => {
    expect(phaseBands([mv(1, 'best')])).toEqual({ bookEnd: 0, middlegame: null, endgame: null });
  });
});

describe('chipCounts / matchesChip', () => {
  it('counts one colour only, with the extra labels', () => {
    expect(chipCounts(game, 'white')).toEqual({
      book: 1, best: 1, good: 0, inaccuracy: 1, mistake: 1, blunder: 1, only_move: 1, missed_chance: 1, time_trouble: 1,
    });
    expect(chipCounts(game, 'black')).toMatchObject({ book: 1, mistake: 1, good: 1, blunder: 1, only_move: 0 });
  });
  it('matches extra labels and classes', () => {
    expect(matchesChip(game[2], 'only_move')).toBe(true);
    expect(matchesChip(game[2], 'best')).toBe(true);
    expect(matchesChip(game[4], 'missed_chance')).toBe(true);
    expect(matchesChip(game[6], 'time_trouble')).toBe(true);
    expect(matchesChip(game[6], 'mistake')).toBe(false);
  });
});
