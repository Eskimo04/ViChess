import { Chess } from 'chess.js';

import { getLineWinPercentage, getPositionWinPercentage } from '@/lib/analysis/winPercentage';
import { getLineEvalLabel, uciMoveParams } from '@/lib/chess';
import { evaluatePosition, type EvalHandle } from '@/lib/engine/analysis';
import type { LineEval, PositionEval } from '@/types/chess';
import { keyToFen, playUci, type RepMove } from './repertoire';

export type EngineVerdict = 'good' | 'dubious' | 'bad';

export interface EngineCheckResult {
  fen: string;
  uci: string;
  san: string;
  verdict: EngineVerdict;
  /** Win-% the move gives away compared to the engine's choice (mover's view). */
  loss: number;
  /** Engine's preferred move, when it differs. */
  best?: { uci: string; san: string; evalLabel: string };
  /** Evaluation after the repertoire move (White's view). */
  evalLabel: string;
  depth: number;
}

export interface EngineCheckOptions {
  depth: number;
  /** Win-% loss that marks a move as dubious; twice this is "bad". */
  threshold: number;
  useCloud?: boolean;
}

export const verdictFor = (loss: number, threshold: number): EngineVerdict =>
  loss >= threshold * 2 ? 'bad' : loss >= threshold ? 'dubious' : 'good';

const sanOf = (fen: string, uci: string): string => {
  try {
    return new Chess(fen).move(uciMoveParams(uci)).san;
  } catch {
    return uci;
  }
};

/**
 * Pure part of a check: compares the move with the engine's lines for the
 * position, or with the evaluation of the position after the move.
 */
export const judgeMove = (
  fen: string,
  uci: string,
  before: PositionEval,
  after: PositionEval | null,
  threshold: number,
): Omit<EngineCheckResult, 'fen' | 'uci' | 'san'> | null => {
  const lines = before.lines.filter(
    (line) => line.pv.length && (line.cp !== undefined || line.mate !== undefined),
  );
  if (!lines.length) return null;
  const whiteMoves = fen.split(' ')[1] === 'w';
  const sign = whiteMoves ? 1 : -1;
  const bestLine = lines[0];
  const bestWin = getLineWinPercentage(bestLine);
  const ownLine: LineEval | undefined = lines.find((line) => line.pv[0] === uci);

  let moveWin: number;
  let evalLabel: string;
  if (ownLine) {
    moveWin = getLineWinPercentage(ownLine);
    evalLabel = getLineEvalLabel(ownLine);
  } else if (after?.lines.length) {
    moveWin = getPositionWinPercentage(after);
    evalLabel = getLineEvalLabel(after.lines[0]);
  } else {
    return null;
  }
  const loss = Math.max(0, (bestWin - moveWin) * sign);
  const depth = Math.min(bestLine.depth, ownLine?.depth ?? after?.lines[0]?.depth ?? bestLine.depth);
  const bestUci = bestLine.pv[0];
  return {
    verdict: verdictFor(loss, Math.max(1, threshold)),
    loss,
    evalLabel,
    depth,
    best:
      bestUci !== uci
        ? { uci: bestUci, san: sanOf(fen, bestUci), evalLabel: getLineEvalLabel(bestLine) }
        : undefined,
  };
};

export interface CheckHandle<T> {
  promise: Promise<T | null>;
  cancel(): void;
}

/** Checks one repertoire move with the engine. Resolves null when cancelled or unevaluable. */
export function checkMove(
  move: Pick<RepMove, 'fen' | 'uci' | 'san'>,
  options: EngineCheckOptions,
): CheckHandle<EngineCheckResult> {
  let cancelled = false;
  let current: EvalHandle | null = null;
  const fen = keyToFen(move.fen);

  const promise = (async (): Promise<EngineCheckResult | null> => {
    current = evaluatePosition({ fen, depth: options.depth, multiPv: 3, useCloud: options.useCloud });
    const before = await current.promise;
    if (cancelled || !before) return null;
    let after: PositionEval | null = null;
    if (!before.lines.some((line) => line.pv[0] === move.uci)) {
      const next = playUci(fen, move.uci);
      if (!next) return null;
      current = evaluatePosition({
        fen: next.fen,
        depth: Math.max(8, options.depth - 1),
        multiPv: 1,
        useCloud: options.useCloud,
      });
      after = await current.promise;
      if (cancelled || !after) return null;
    }
    const judged = judgeMove(fen, move.uci, before, after, options.threshold);
    return judged ? { fen: move.fen, uci: move.uci, san: move.san, ...judged } : null;
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      current?.cancel();
    },
  };
}

/**
 * Checks several moves one after another (the engine runs one search at a
 * time). `onResult` fires as each move is done.
 */
export function checkMoves(
  moves: Pick<RepMove, 'fen' | 'uci' | 'san'>[],
  options: EngineCheckOptions & {
    onResult?: (result: EngineCheckResult, done: number, total: number) => void;
    /** After every move, evaluated or not. */
    onProgress?: (done: number, total: number) => void;
  },
): CheckHandle<EngineCheckResult[]> {
  let cancelled = false;
  let current: CheckHandle<EngineCheckResult> | null = null;
  const promise = (async () => {
    const results: EngineCheckResult[] = [];
    for (let i = 0; i < moves.length; i++) {
      if (cancelled) return null;
      current = checkMove(moves[i], options);
      const result = await current.promise;
      if (cancelled) return null;
      if (result) {
        results.push(result);
        options.onResult?.(result, i + 1, moves.length);
      }
      options.onProgress?.(i + 1, moves.length);
    }
    return results;
  })();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      current?.cancel();
    },
  };
}
