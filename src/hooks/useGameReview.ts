import { useEffect, useRef, useState } from 'react';

import { saveAnalysis } from '@/lib/db/games';
import { analyzeGame, type AnalyzeGameHandle } from '@/lib/engine/analysis';
import { errorMessage } from '@/lib/format';
import { invalidateGameData, queryClient, queryKeys } from '@/lib/queryClient';
import { getSettings } from '@/state/settings';
import type { GameEval } from '@/types/chess';

export interface ReviewRequest {
  fens: string[];
  uciMoves: string[];
  ratings?: { white?: number; black?: number };
}

export interface GameReviewState {
  running: boolean;
  /** 0 to 100. */
  progress: number;
  error?: string;
}

/**
 * Runs a full game review with the engine and saves it with the game.
 * Leaving the screen cancels it; positions already evaluated stay cached,
 * so starting again picks up quickly.
 */
export function useGameReview(gameId: string | undefined) {
  const [state, setState] = useState<GameReviewState>({ running: false, progress: 0 });
  const handle = useRef<AnalyzeGameHandle | null>(null);

  useEffect(
    () => () => {
      handle.current?.cancel();
      handle.current = null;
    },
    [],
  );

  const start = async (request: ReviewRequest): Promise<GameEval | null> => {
    handle.current?.cancel();
    const settings = getSettings();
    setState({ running: true, progress: 0 });
    const current = analyzeGame({
      fens: request.fens,
      uciMoves: request.uciMoves,
      depth: settings.reviewDepth,
      // Two lines at least: "only move" and brilliancy checks compare them.
      multiPv: Math.max(2, settings.multiPv),
      playersRatings: request.ratings,
      onProgress: (progress) => {
        if (handle.current === current) setState({ running: true, progress });
      },
    });
    handle.current = current;
    try {
      const result = await current.promise;
      if (handle.current !== current) return null;
      handle.current = null;
      if (!result) {
        setState({ running: false, progress: 0 });
        return null;
      }
      if (gameId) {
        await saveAnalysis(gameId, result);
        queryClient.setQueryData(queryKeys.analysis(gameId), result);
        invalidateGameData();
      }
      setState({ running: false, progress: 100 });
      return result;
    } catch (error) {
      if (handle.current === current) handle.current = null;
      setState({ running: false, progress: 0, error: errorMessage(error) });
      return null;
    }
  };

  const cancel = () => {
    handle.current?.cancel();
    handle.current = null;
    setState({ running: false, progress: 0 });
  };

  return { ...state, start, cancel };
}
