import { describe, expect, it } from '@jest/globals';

import {
  createMoveLine,
  lineFen,
  lineLastMove,
  lineNext,
  linePlayed,
  moveLineReducer,
  uciToGameMoves,
  type MoveLine,
  type MoveLineAction,
} from '@/lib/analysis/line';
import { makeUciMove } from '@/lib/analysis/navigator';
import { DEFAULT_POSITION } from '@/lib/chess';

const run = (state: MoveLine, ...actions: MoveLineAction[]) => actions.reduce(moveLineReducer, state);

const play = (state: MoveLine, uci: string): MoveLineAction => {
  const move = makeUciMove(lineFen(state), uci);
  if (!move) throw new Error(`illegal ${uci}`);
  return { type: 'play', move };
};

describe('move line', () => {
  it('builds moves from UCI and stops at an illegal move', () => {
    const moves = uciToGameMoves(DEFAULT_POSITION, ['e2e4', 'e7e5', 'e1e3', 'g1f3']);
    expect(moves.map((move) => move.san)).toEqual(['e4', 'e5']);
  });

  it('plays, steps back and forward', () => {
    let line = createMoveLine(DEFAULT_POSITION);
    line = run(line, play(line, 'e2e4'));
    line = run(line, play(line, 'c7c5'));
    expect(line.ply).toBe(2);
    expect(lineLastMove(line)?.san).toBe('c5');
    line = run(line, { type: 'prev' }, { type: 'prev' }, { type: 'prev' });
    expect(line.ply).toBe(0);
    expect(lineFen(line)).toBe(DEFAULT_POSITION);
    line = run(line, { type: 'last' });
    expect(line.ply).toBe(2);
    line = run(line, { type: 'next' });
    expect(line.ply).toBe(2);
  });

  it('keeps the line when the next move is replayed and replaces it otherwise', () => {
    const moves = uciToGameMoves(DEFAULT_POSITION, ['e2e4', 'e7e5', 'g1f3', 'b8c6']);
    let line = createMoveLine(DEFAULT_POSITION, moves, 2);
    line = run(line, play(line, 'g1f3'));
    expect(line.moves).toHaveLength(4);
    expect(line.ply).toBe(3);
    expect(lineNext(line)?.san).toBe('Nc6');

    line = run(line, { type: 'goto', ply: 2 });
    line = run(line, play(line, 'f1c4'));
    expect(line.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Bc4']);
    expect(line.ply).toBe(3);
    expect(linePlayed(line)).toHaveLength(3);
  });

  it('clamps positions and replaces the whole line', () => {
    const moves = uciToGameMoves(DEFAULT_POSITION, ['d2d4', 'g8f6']);
    let line = createMoveLine(DEFAULT_POSITION, moves, 10);
    expect(line.ply).toBe(2);
    line = run(line, { type: 'goto', ply: -3 });
    expect(line.ply).toBe(0);
    line = run(line, { type: 'set', moves: moves.slice(0, 1) });
    expect(line.ply).toBe(1);
    expect(lineLastMove(line)?.san).toBe('d4');
  });
});
