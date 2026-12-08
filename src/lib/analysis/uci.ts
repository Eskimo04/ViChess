import { formatUciPv } from '@/lib/chess';
import type { LineEval, PositionEval } from '@/types/chess';

/**
 * Turns raw UCI output into a PositionEval. Scores are converted to White's
 * point of view. Ported from Chesskit.
 */
export const parseEvaluationResults = (results: string[], fen: string): PositionEval => {
  const parsedResults: PositionEval = {
    lines: [],
  };
  const tempResults: Record<string, LineEval> = {};

  for (const result of results) {
    if (result.startsWith('bestmove')) {
      const bestMove = getResultProperty(result, 'bestmove');
      if (bestMove && bestMove !== '(none)') {
        parsedResults.bestMove = bestMove;
      }
    }

    if (result.startsWith('info')) {
      const pv = getResultPv(result, fen);
      const multiPv = getResultProperty(result, 'multipv') ?? (pv ? '1' : undefined);
      const depth = getResultProperty(result, 'depth');
      if (!pv || !multiPv || !depth) continue;

      if (tempResults[multiPv] && parseInt(depth, 10) < tempResults[multiPv].depth) {
        continue;
      }

      const cp = getResultProperty(result, 'cp');
      const mate = getResultProperty(result, 'mate');

      tempResults[multiPv] = {
        pv,
        cp: cp ? parseInt(cp, 10) : undefined,
        mate: mate ? parseInt(mate, 10) : undefined,
        depth: parseInt(depth, 10),
        multiPv: parseInt(multiPv, 10),
      };
    }
  }

  parsedResults.lines = Object.values(tempResults).sort(sortLines);

  const whiteToPlay = fen.split(' ')[1] === 'w';
  if (!whiteToPlay) {
    parsedResults.lines = parsedResults.lines.map((line) => ({
      ...line,
      cp: line.cp ? -line.cp : line.cp,
      mate: line.mate ? -line.mate : line.mate,
    }));
  }

  return parsedResults;
};

export const sortLines = (a: LineEval, b: LineEval): number => {
  if (a.mate !== undefined && b.mate !== undefined) {
    if (a.mate > 0 && b.mate < 0) return -1;
    if (a.mate < 0 && b.mate > 0) return 1;
    return a.mate - b.mate;
  }

  if (a.mate !== undefined) {
    return -a.mate;
  }

  if (b.mate !== undefined) {
    return b.mate;
  }

  return (b.cp ?? 0) - (a.cp ?? 0);
};

export const getResultProperty = (result: string, property: string): string | undefined => {
  const splitResult = result.split(' ');
  const propertyIndex = splitResult.indexOf(property);

  if (propertyIndex === -1 || propertyIndex + 1 >= splitResult.length) {
    return undefined;
  }

  return splitResult[propertyIndex + 1];
};

const getResultPv = (result: string, fen: string): string[] | undefined => {
  const splitResult = result.split(' ');
  const pvIndex = splitResult.indexOf('pv');

  if (pvIndex === -1 || pvIndex + 1 >= splitResult.length) {
    return undefined;
  }

  const rawPv = splitResult.slice(pvIndex + 1).filter(Boolean);
  return formatUciPv(fen, rawPv);
};
