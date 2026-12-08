import {
  fetchLichessExplorer,
  fetchMastersExplorer,
  LichessAuthRequiredError,
  type ExplorerResult,
} from '@/lib/api/lichess';
import { HttpError } from '@/lib/api/http';
import { clearLichessAuth, getLichessAuth } from '@/lib/auth/lichessAuth';
import { positionKey } from '@/lib/chess';
import {
  getCachedExplorer,
  getPersonalMoves,
  getStaleExplorer,
  putCachedExplorer,
} from '@/lib/db/explorer';
import type { ExplorerSource } from '@/state/settings';

export type { ExplorerSource } from '@/state/settings';

export interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  total: number;
  averageRating?: number;
  lastPlayed?: number;
}

export interface ExplorerData {
  source: ExplorerSource;
  white: number;
  draws: number;
  black: number;
  total: number;
  moves: ExplorerMoveStat[];
  opening?: { eco: string; name: string } | null;
  /** Shown from the offline cache; may be outdated. */
  stale?: boolean;
}

export interface ExplorerQuery {
  /** Lichess database filters. */
  speeds: string[];
  ratings: number[];
  /** Personal explorer: accounts, the color they played and speeds. */
  accountIds: string[];
  color?: 'w' | 'b';
  personalSpeeds?: string[];
}

export class ExplorerOfflineError extends Error {
  constructor() {
    super('The opening explorer needs an internet connection for this position.');
    this.name = 'ExplorerOfflineError';
  }
}

const DAY = 24 * 60 * 60 * 1000;
const MASTERS_MAX_AGE = 30 * DAY;
const LICHESS_MAX_AGE = 7 * DAY;

const fromResult = (source: ExplorerSource, result: ExplorerResult, stale = false): ExplorerData => {
  const moves = (result.moves ?? []).map((move) => ({
    uci: move.uci,
    san: move.san,
    white: move.white,
    draws: move.draws,
    black: move.black,
    total: move.white + move.draws + move.black,
    averageRating: move.averageRating,
  }));
  return {
    source,
    white: result.white,
    draws: result.draws,
    black: result.black,
    total: result.white + result.draws + result.black,
    moves,
    opening: result.opening ?? null,
    stale,
  };
};

/** Cached remote request with an offline fallback to any older copy. */
async function cachedRemote(
  source: ExplorerSource,
  key: string,
  maxAge: number,
  fetcher: () => Promise<ExplorerResult>,
): Promise<ExplorerData> {
  const fresh = await getCachedExplorer<ExplorerResult>(key, maxAge);
  if (fresh) return fromResult(source, fresh);
  try {
    const result = await fetcher();
    void putCachedExplorer(key, result);
    return fromResult(source, result);
  } catch (error) {
    if (error instanceof LichessAuthRequiredError) throw error;
    const stale = await getStaleExplorer<ExplorerResult>(key);
    if (stale) return fromResult(source, stale, true);
    if (error instanceof HttpError && error.status === 429) {
      throw new Error('The explorer is busy. Try again in a minute.');
    }
    throw new ExplorerOfflineError();
  }
}

export async function getExplorerData(
  fen: string,
  source: ExplorerSource,
  query: ExplorerQuery,
): Promise<ExplorerData> {
  const key = positionKey(fen);

  if (source === 'masters') {
    return cachedRemote('masters', `masters|${key}`, MASTERS_MAX_AGE, () => fetchMastersExplorer(fen));
  }

  if (source === 'lichess') {
    const speeds = [...query.speeds].sort();
    const ratings = [...query.ratings].sort((a, b) => a - b);
    const cacheKey = `lichess|${speeds.join(',')}|${ratings.join(',')}|${key}`;
    return cachedRemote('lichess', cacheKey, LICHESS_MAX_AGE, async () => {
      const auth = await getLichessAuth();
      if (!auth) throw new LichessAuthRequiredError();
      try {
        return await fetchLichessExplorer(fen, { speeds, ratings, token: auth.token });
      } catch (error) {
        // A revoked or expired token: forget it so the app asks to sign in again.
        if (error instanceof LichessAuthRequiredError) await clearLichessAuth();
        throw error;
      }
    });
  }

  const stats = await getPersonalMoves(fen, {
    accountIds: query.accountIds,
    color: query.color,
    speeds: query.personalSpeeds,
  });
  const moves = stats.map((move) => ({ ...move, total: move.white + move.draws + move.black }));
  const white = moves.reduce((sum, move) => sum + move.white, 0);
  const draws = moves.reduce((sum, move) => sum + move.draws, 0);
  const black = moves.reduce((sum, move) => sum + move.black, 0);
  return { source: 'personal', white, draws, black, total: white + draws + black, moves };
}

/** Share of games won/drawn/lost, in percent (rounded so they add up to 100). */
export const resultShares = (stats: { white: number; draws: number; black: number }) => {
  const total = stats.white + stats.draws + stats.black;
  if (!total) return { white: 0, draws: 0, black: 0 };
  const white = Math.round((stats.white / total) * 100);
  const black = Math.round((stats.black / total) * 100);
  return { white, draws: Math.max(0, 100 - white - black), black };
};
