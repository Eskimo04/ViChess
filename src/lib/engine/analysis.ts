import { computeAccuracy } from '@/lib/analysis/accuracy';
import { getMovesClassification } from '@/lib/analysis/classification';
import { computeEstimatedElo } from '@/lib/analysis/estimateElo';
import { parseEvaluationResults } from '@/lib/analysis/uci';
import { getLichessEval } from '@/lib/api/lichess';
import { getIsStalemate, getWhoIsCheckmated } from '@/lib/chess';
import { getCachedEval, saveEval } from '@/lib/db/evals';
import type { GameEval, PositionEval } from '@/types/chess';
import { engine, type SearchHandle } from './engine';

export const ANALYSIS_OPTIONS = { UCI_LimitStrength: false, 'Skill Level': 20 } as const;

/** Evaluation of a finished position, without asking the engine. */
export const getTerminalEval = (fen: string): PositionEval | null => {
  const whoIsCheckmated = getWhoIsCheckmated(fen);
  if (whoIsCheckmated) {
    return {
      lines: [{ pv: [], depth: 0, multiPv: 1, mate: whoIsCheckmated === 'w' ? -1 : 1 }],
    };
  }
  if (getIsStalemate(fen)) {
    return { lines: [{ pv: [], depth: 0, multiPv: 1, cp: 0 }] };
  }
  return null;
};

export interface EvalRequest {
  fen: string;
  depth: number;
  multiPv: number;
  /** Ask Lichess' cloud first (500 ms budget). */
  useCloud?: boolean;
  onUpdate?: (positionEval: PositionEval) => void;
}

export interface EvalHandle {
  promise: Promise<PositionEval | null>;
  cancel(): void;
}

/**
 * Evaluates one position: stored evaluation, then Lichess cloud, then the
 * local engine (with live updates). Resolves null when cancelled.
 */
export function evaluatePosition(request: EvalRequest): EvalHandle {
  let cancelled = false;
  let search: SearchHandle | null = null;
  const label = engine.getState().label;

  const promise = (async (): Promise<PositionEval | null> => {
    const terminal = getTerminalEval(request.fen);
    if (terminal) return terminal;

    const cached = await getCachedEval(request.fen, request.depth, request.multiPv, label);
    if (cancelled) return null;
    if (cached) {
      request.onUpdate?.(cached);
      return cached;
    }

    if (request.useCloud) {
      const cloud = await getLichessEval(request.fen, request.multiPv);
      if (cancelled) return null;
      if (cloud.lines.length >= request.multiPv && cloud.lines[0].depth >= request.depth) {
        request.onUpdate?.(cloud);
        return cloud;
      }
    }

    search = engine.search({
      fen: request.fen,
      go: `depth ${request.depth}`,
      options: { ...ANALYSIS_OPTIONS, MultiPV: request.multiPv },
      onUpdate: request.onUpdate
        ? (lines) => {
            if (!cancelled) request.onUpdate?.(parseEvaluationResults(lines, request.fen));
          }
        : undefined,
    });
    const lines = await search.promise;
    if (!lines || cancelled) return null;
    const result = parseEvaluationResults(lines, request.fen);
    if (result.lines.length) {
      void saveEval(request.fen, result, request.multiPv, engine.getState().label);
    }
    return result;
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      search?.cancel();
    },
  };
}

export interface AnalyzeGameParams {
  fens: string[];
  uciMoves: string[];
  depth: number;
  multiPv: number;
  playersRatings?: { white?: number; black?: number };
  onProgress?: (percent: number) => void;
}

export interface AnalyzeGameHandle {
  promise: Promise<GameEval | null>;
  cancel(): void;
}

/** Full game review: evaluates every position, then classifies the moves. */
export function analyzeGame(params: AnalyzeGameParams): AnalyzeGameHandle {
  let cancelled = false;
  let current: EvalHandle | null = null;

  const promise = (async (): Promise<GameEval | null> => {
    await engine.ensureReady();
    const { fens, uciMoves, depth, multiPv } = params;
    const positions: PositionEval[] = new Array(fens.length);
    params.onProgress?.(1);

    for (let i = 0; i < fens.length; i++) {
      if (cancelled) return null;
      current = evaluatePosition({ fen: fens[i], depth, multiPv });
      const result = await current.promise;
      if (cancelled || !result) return null;
      positions[i] = result.lines.length
        ? result
        : // An engine hiccup: treat the position as equal rather than failing.
          { lines: [{ pv: [], depth: 0, multiPv: 1, cp: 0 }] };
      const progress = (i + 1) / fens.length;
      params.onProgress?.(99 - Math.exp(-4 * progress) * 99);
    }

    const classified = getMovesClassification(positions, uciMoves, fens);
    const accuracy = computeAccuracy(positions);
    const estimatedElo = computeEstimatedElo(
      positions,
      params.playersRatings?.white,
      params.playersRatings?.black,
    );
    params.onProgress?.(100);

    return {
      positions: classified,
      accuracy,
      estimatedElo,
      settings: {
        engine: engine.getState().idName ?? engine.getState().label,
        date: new Date().toISOString(),
        depth,
        multiPv,
      },
    };
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      current?.cancel();
    },
  };
}

// ---- Bot -----------------------------------------------------------------------

export const BOT_MIN_ELO = 400;
export const ENGINE_MIN_ELO = 1320;
export const BOT_MAX_ELO = 3190;

/**
 * Picks a weaker move for ratings below Stockfish's UCI_Elo floor: the lower
 * the rating, the more likely a worse line is chosen. Scores in
 * `positionEval` must be relative to the side to move.
 */
export const pickWeakMove = (
  positionEval: PositionEval,
  elo: number,
  random: () => number = Math.random,
): string | undefined => {
  const lines = positionEval.lines.filter((line) => line.pv.length);
  if (!lines.length) return positionEval.bestMove;
  // 400 -> temperature 260cp, 1320 -> 30cp
  const progress = Math.min(1, Math.max(0, (elo - BOT_MIN_ELO) / (ENGINE_MIN_ELO - BOT_MIN_ELO)));
  const temperature = 260 - progress * 230;
  const scoreOf = (cp?: number, mate?: number) =>
    mate !== undefined ? (mate > 0 ? 10000 - mate : -10000 - mate) : (cp ?? 0);
  const scores = lines.map((line) => scoreOf(line.cp, line.mate));
  const best = Math.max(...scores);
  const weights = scores.map((score) => Math.exp((score - best) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = random() * total;
  for (let i = 0; i < lines.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return lines[i].pv[0];
  }
  return lines[0].pv[0];
};

/**
 * Bot move in UCI, or undefined when the game is over (or `signal` aborted
 * the search).
 */
export async function getBotMove(
  fen: string,
  elo: number,
  options: { signal?: AbortSignal } = {},
): Promise<string | undefined> {
  await engine.ensureReady();
  if (options.signal?.aborted) return undefined;
  const whiteToMove = fen.split(' ')[1] === 'w';
  const watch = (handle: SearchHandle) => {
    options.signal?.addEventListener('abort', () => handle.cancel(), { once: true });
    return handle;
  };

  if (elo >= ENGINE_MIN_ELO || !engine.supportsOption('MultiPV')) {
    const handle = watch(
      engine.search({
        fen,
        go: 'depth 16 movetime 2500',
        options: {
          MultiPV: 1,
          'Skill Level': 20,
          UCI_LimitStrength: true,
          UCI_Elo: Math.max(ENGINE_MIN_ELO, Math.min(BOT_MAX_ELO, Math.round(elo))),
        },
      }),
    );
    const lines = await handle.promise;
    const bestMove = lines?.find((line) => line.startsWith('bestmove'))?.split(' ')[1];
    return bestMove && bestMove !== '(none)' ? bestMove : undefined;
  }

  // Beginner levels: shallow multi-line search, then a weighted pick.
  const depth = elo < 800 ? 4 : elo < 1100 ? 6 : 8;
  const handle = watch(
    engine.search({
      fen,
      go: `depth ${depth}`,
      options: { UCI_LimitStrength: false, 'Skill Level': 0, MultiPV: 5 },
    }),
  );
  const lines = await handle.promise;
  if (!lines) return undefined;
  const positionEval = parseEvaluationResults(lines, fen);
  // parseEvaluationResults returns White-relative scores; flip for Black.
  const relative: PositionEval = whiteToMove
    ? positionEval
    : {
        ...positionEval,
        lines: positionEval.lines.map((line) => ({
          ...line,
          cp: line.cp !== undefined ? -line.cp : undefined,
          mate: line.mate !== undefined ? -line.mate : undefined,
        })),
      };
  return pickWeakMove(relative, elo) ?? positionEval.bestMove;
}
