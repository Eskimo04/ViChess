import type { GameMove } from '@/lib/chess';
import { makeUciMove } from './navigator';

/**
 * A single line of moves to step through (explorer, repertoire builder).
 * Playing a move other than the next one replaces the rest of the line.
 */
export interface MoveLine {
  startFen: string;
  moves: GameMove[];
  /** Moves played (0 = start position). */
  ply: number;
}

export type MoveLineAction =
  | { type: 'play'; move: GameMove }
  | { type: 'goto'; ply: number }
  | { type: 'prev' }
  | { type: 'next' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'set'; moves: GameMove[]; ply?: number };

const clampPly = (ply: number, length: number) => Math.max(0, Math.min(length, Math.round(ply)));

export const createMoveLine = (startFen: string, moves: GameMove[] = [], ply = moves.length): MoveLine => ({
  startFen,
  moves,
  ply: clampPly(ply, moves.length),
});

export function moveLineReducer(state: MoveLine, action: MoveLineAction): MoveLine {
  switch (action.type) {
    case 'play': {
      const next = state.moves[state.ply];
      if (next && next.uci === action.move.uci) return { ...state, ply: state.ply + 1 };
      return { ...state, moves: [...state.moves.slice(0, state.ply), action.move], ply: state.ply + 1 };
    }
    case 'goto': {
      const ply = clampPly(action.ply, state.moves.length);
      return ply === state.ply ? state : { ...state, ply };
    }
    case 'prev':
      return state.ply > 0 ? { ...state, ply: state.ply - 1 } : state;
    case 'next':
      return state.ply < state.moves.length ? { ...state, ply: state.ply + 1 } : state;
    case 'first':
      return state.ply > 0 ? { ...state, ply: 0 } : state;
    case 'last':
      return state.ply < state.moves.length ? { ...state, ply: state.moves.length } : state;
    case 'set':
      return {
        ...state,
        moves: action.moves,
        ply: clampPly(action.ply ?? action.moves.length, action.moves.length),
      };
  }
}

export const lineFen = (line: MoveLine): string => (line.ply > 0 ? line.moves[line.ply - 1].after : line.startFen);

export const lineLastMove = (line: MoveLine): GameMove | undefined =>
  line.ply > 0 ? line.moves[line.ply - 1] : undefined;

/** Moves from the start to the current position. */
export const linePlayed = (line: MoveLine): GameMove[] => line.moves.slice(0, line.ply);

/** The next move of the line, if any. */
export const lineNext = (line: MoveLine): GameMove | undefined => line.moves[line.ply];

/** Turns UCI moves into game moves, stopping at the first illegal one. */
export function uciToGameMoves(startFen: string, uciMoves: string[]): GameMove[] {
  const moves: GameMove[] = [];
  let fen = startFen;
  for (const uci of uciMoves) {
    const move = makeUciMove(fen, uci);
    if (!move) break;
    moves.push(move);
    fen = move.after;
  }
  return moves;
}
