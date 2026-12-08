import { Chess } from 'chess.js';

import { toGameMove, uciMoveParams, type GameMove } from '@/lib/chess';

/**
 * Position navigation for the analysis screens: the game's main line plus one
 * side line ("variation") the user is exploring. Pure, so it is easy to test.
 */

export interface Variation {
  /** Main-line ply (position index) the variation starts from. */
  fromPly: number;
  moves: GameMove[];
}

export interface NavigatorState {
  startFen: string;
  mainLine: GameMove[];
  /** Main-line position index: 0 is the start, `mainLine.length` the end. */
  ply: number;
  /** While set, `ply` equals `variation.fromPly`. */
  variation: Variation | null;
  /** Variation moves played (0 = at its starting position). */
  varPly: number;
  /** Moves at the end of the main line extend it (analysis board). */
  editable: boolean;
}

export type NavigatorAction =
  | { type: 'reset'; startFen: string; mainLine: GameMove[]; editable?: boolean; ply?: number }
  | { type: 'goto'; ply: number }
  | { type: 'gotoVariation'; varPly: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'move'; move: GameMove }
  | { type: 'exitVariation' }
  | { type: 'promoteVariation' };

export const createNavigator = (
  startFen: string,
  mainLine: GameMove[],
  options: { editable?: boolean; ply?: number } = {},
): NavigatorState => ({
  startFen,
  mainLine,
  ply: clampPly(options.ply ?? 0, mainLine.length),
  variation: null,
  varPly: 0,
  editable: !!options.editable,
});

const clampPly = (ply: number, max: number) => Math.max(0, Math.min(max, Math.round(ply)));

export const inVariation = (state: NavigatorState): boolean => !!state.variation && state.varPly > 0;

/** Move that led to the current position, if any. */
export const currentMove = (state: NavigatorState): GameMove | undefined => {
  if (state.variation && state.varPly > 0) return state.variation.moves[state.varPly - 1];
  return state.ply > 0 ? state.mainLine[state.ply - 1] : undefined;
};

export const currentFen = (state: NavigatorState): string => currentMove(state)?.after ?? state.startFen;

/** Main-line position index the current position belongs to, or null inside a variation. */
export const mainLinePly = (state: NavigatorState): number | null => (inVariation(state) ? null : state.ply);

export const canGoBack = (state: NavigatorState): boolean => state.ply > 0 || inVariation(state);

export const canGoForward = (state: NavigatorState): boolean =>
  state.variation
    ? state.varPly < state.variation.moves.length
    : state.ply < state.mainLine.length;

const leaveVariation = (state: NavigatorState, ply: number): NavigatorState => ({
  ...state,
  variation: null,
  varPly: 0,
  ply: clampPly(ply, state.mainLine.length),
});

export function navigatorReducer(state: NavigatorState, action: NavigatorAction): NavigatorState {
  switch (action.type) {
    case 'reset':
      return createNavigator(action.startFen, action.mainLine, {
        editable: action.editable ?? state.editable,
        ply: action.ply,
      });

    case 'goto':
      if (!state.variation && clampPly(action.ply, state.mainLine.length) === state.ply) return state;
      return leaveVariation(state, action.ply);

    case 'gotoVariation': {
      if (!state.variation) return state;
      const varPly = clampPly(action.varPly, state.variation.moves.length);
      return varPly === state.varPly ? state : { ...state, varPly };
    }

    case 'next':
      if (state.variation) {
        if (state.varPly >= state.variation.moves.length) return state;
        return { ...state, varPly: state.varPly + 1 };
      }
      if (state.ply >= state.mainLine.length) return state;
      return { ...state, ply: state.ply + 1 };

    case 'prev':
      if (state.variation) {
        if (state.varPly > 0) return { ...state, varPly: state.varPly - 1 };
        return leaveVariation(state, state.ply - 1);
      }
      if (state.ply === 0) return state;
      return { ...state, ply: state.ply - 1 };

    case 'first':
      if (!state.variation && state.ply === 0) return state;
      return leaveVariation(state, 0);

    case 'last':
      if (state.variation) {
        const end = state.variation.moves.length;
        return end === state.varPly ? state : { ...state, varPly: end };
      }
      if (state.ply === state.mainLine.length) return state;
      return { ...state, ply: state.mainLine.length };

    case 'move':
      return playMove(state, action.move);

    case 'exitVariation':
      if (!state.variation) return state;
      return leaveVariation(state, state.variation.fromPly);

    case 'promoteVariation': {
      const { variation } = state;
      if (!state.editable || !variation || !variation.moves.length) return state;
      const mainLine = [...state.mainLine.slice(0, variation.fromPly), ...variation.moves];
      return {
        ...state,
        mainLine,
        ply: variation.fromPly + state.varPly,
        variation: null,
        varPly: 0,
      };
    }
  }
}

function playMove(state: NavigatorState, move: GameMove): NavigatorState {
  const { variation } = state;

  if (variation) {
    // At the variation's start the main-line move is still the way forward.
    if (state.varPly === 0 && state.mainLine[state.ply]?.uci === move.uci) {
      return leaveVariation(state, state.ply + 1);
    }
    if (variation.moves[state.varPly]?.uci === move.uci) {
      return { ...state, varPly: state.varPly + 1 };
    }
    return {
      ...state,
      variation: { ...variation, moves: [...variation.moves.slice(0, state.varPly), move] },
      varPly: state.varPly + 1,
    };
  }

  if (state.mainLine[state.ply]?.uci === move.uci) {
    return { ...state, ply: state.ply + 1 };
  }
  if (state.editable && state.ply === state.mainLine.length) {
    return { ...state, mainLine: [...state.mainLine, move], ply: state.ply + 1 };
  }
  return { ...state, variation: { fromPly: state.ply, moves: [move] }, varPly: 1 };
}

/** The move as a GameMove, or null when it is illegal in `fen`. */
export const makeMove = (
  fen: string,
  move: { from: string; to: string; promotion?: string },
): GameMove | null => {
  try {
    const game = new Chess(fen);
    return toGameMove(game.move({ from: move.from, to: move.to, promotion: move.promotion }));
  } catch {
    return null;
  }
};

export const makeUciMove = (fen: string, uci: string): GameMove | null => makeMove(fen, uciMoveParams(uci));

/** Main line (or the main line up to the variation, then the variation) as a list of moves. */
export const lineToCurrent = (state: NavigatorState): GameMove[] =>
  state.variation
    ? [...state.mainLine.slice(0, state.ply), ...state.variation.moves.slice(0, state.varPly)]
    : state.mainLine.slice(0, state.ply);

/** "12." for White's 12th move, "12…" for Black's. */
export const moveNumberLabel = (fenBefore: string, color: 'w' | 'b'): string => {
  const fullMove = Number(fenBefore.split(' ')[5]) || 1;
  return color === 'w' ? `${fullMove}.` : `${fullMove}…`;
};
