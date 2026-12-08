import { Chess } from 'chess.js';

import { getWinPercentageLoss } from '@/lib/analysis/classification';
import { positionKey, uciMoveParams } from '@/lib/chess';
import type { RepIndex } from '@/lib/trainer/repertoire';
import { MoveClassification, type GameEval } from '@/types/chess';

export interface MoveRef {
  uci: string;
  san: string;
}

export type RepertoireWalk =
  /** The game stayed in the repertoire until the prepared line (or the game) ended. */
  | { kind: 'followed'; plies: number }
  /** The player chose a move outside their repertoire. */
  | { kind: 'deviation'; ply: number; fen: string; played: MoveRef; expected: MoveRef[] }
  /** The opponent played a move the repertoire does not cover. */
  | { kind: 'gap'; ply: number; fen: string; move: MoveRef };

/**
 * Follows a game's opening moves through a repertoire of `color`.
 * `line` holds UCI moves from the standard starting position.
 */
export const walkRepertoire = (index: RepIndex, color: 'w' | 'b', line: string[]): RepertoireWalk => {
  const chess = new Chess();
  for (let ply = 0; ply < line.length; ply++) {
    const fen = positionKey(chess.fen());
    const prepared = index.get(fen);
    if (!prepared?.length) return { kind: 'followed', plies: ply };
    const uci = line[ply];
    const inRepertoire = prepared.some((move) => move.uci === uci);
    let san: string;
    try {
      san = chess.move(uciMoveParams(uci)).san;
    } catch {
      return { kind: 'followed', plies: ply };
    }
    if (inRepertoire) continue;
    if (chess.turn() !== color) {
      // After the move it is the opponent's turn, so the player made it.
      return {
        kind: 'deviation',
        ply,
        fen,
        played: { uci, san },
        expected: prepared.map((move) => ({ uci: move.uci, san: move.san })),
      };
    }
    return { kind: 'gap', ply, fen, move: { uci, san } };
  }
  return { kind: 'followed', plies: line.length };
};

const MISTAKES: readonly string[] = [
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

export interface OpeningMistakeHit {
  ply: number;
  /** Position key before the move. */
  fen: string;
  played: MoveRef;
  best?: MoveRef;
  classification: MoveClassification;
  /** Win-% the move gave away. */
  loss: number;
}

/**
 * Inaccuracies, mistakes and blunders `color` made in the first `maxPly`
 * plies of an analysed game. `gameEval.positions[i]` evaluates the position
 * after `i` moves, so the move `line[i]` is classified at `positions[i + 1]`.
 */
export const findOpeningMistakes = (
  gameEval: GameEval,
  line: string[],
  color: 'w' | 'b',
  maxPly: number,
): OpeningMistakeHit[] => {
  const hits: OpeningMistakeHit[] = [];
  const chess = new Chess();
  const limit = Math.min(maxPly, line.length, gameEval.positions.length - 1);
  for (let ply = 0; ply < limit; ply++) {
    const uci = line[ply];
    const before = gameEval.positions[ply];
    const after = gameEval.positions[ply + 1];
    const mover = chess.turn();
    const fen = positionKey(chess.fen());
    let best: MoveRef | undefined;
    if (mover === color && before?.bestMove && before.bestMove !== uci) {
      try {
        const move = chess.move(uciMoveParams(before.bestMove));
        best = { uci: before.bestMove, san: move.san };
        chess.undo();
      } catch {
        best = undefined;
      }
    }
    let san: string;
    try {
      san = chess.move(uciMoveParams(uci)).san;
    } catch {
      break;
    }
    const classification = after?.moveClassification;
    if (mover === color && classification && MISTAKES.includes(classification) && before && after) {
      hits.push({
        ply,
        fen,
        played: { uci, san },
        best,
        classification,
        loss: getWinPercentageLoss(before, after, mover === 'w'),
      });
    }
  }
  return hits;
};
