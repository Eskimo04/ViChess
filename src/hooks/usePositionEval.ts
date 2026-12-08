import { useEffect, useState } from 'react';

import { evaluatePosition } from '@/lib/engine/analysis';
import type { PositionEval } from '@/types/chess';

export interface LiveEval {
  fen: string;
  eval: PositionEval;
  /** The search reached the requested depth (or came from the cache or cloud). */
  done: boolean;
}

export interface PositionEvalOptions {
  enabled: boolean;
  depth: number;
  multiPv: number;
  useCloud: boolean;
}

/**
 * Live evaluation of one position: cached result, Lichess cloud or the local
 * engine with updates while it searches. Restarts when the position changes.
 */
export function usePositionEval(fen: string | null, options: PositionEvalOptions): LiveEval | null {
  const { enabled, depth, multiPv, useCloud } = options;
  const [result, setResult] = useState<LiveEval | null>(null);

  useEffect(() => {
    if (!fen || !enabled) return;
    let active = true;
    const handle = evaluatePosition({
      fen,
      depth,
      multiPv,
      useCloud,
      onUpdate: (positionEval) => {
        if (active && positionEval.lines.length) setResult({ fen, eval: positionEval, done: false });
      },
    });
    handle.promise
      .then((positionEval) => {
        if (active && positionEval?.lines.length) setResult({ fen, eval: positionEval, done: true });
      })
      .catch(() => undefined);
    return () => {
      active = false;
      handle.cancel();
    };
  }, [fen, enabled, depth, multiPv, useCloud]);

  return enabled && result?.fen === fen ? result : null;
}
