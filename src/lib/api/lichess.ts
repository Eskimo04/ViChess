import { sortLines } from '@/lib/analysis/uci';
import { formatUciPv } from '@/lib/chess';
import type { LineEval, PositionEval } from '@/types/chess';
import { getJson, HttpError, request } from './http';

const LICHESS = 'https://lichess.org';

interface LichessEvalBody {
  depth: number;
  pvs: { moves: string; cp?: number; mate?: number }[];
}

/**
 * Lichess cloud evaluation (only for positions somebody analysed deeply).
 * Resolves with no lines when unavailable, offline or slower than 500 ms.
 */
export const getLichessEval = async (fen: string, multiPv = 1): Promise<PositionEval> => {
  try {
    const data = await getJson<LichessEvalBody>(
      `${LICHESS}/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${multiPv}`,
      { timeoutMs: 500 },
    );

    const lines: LineEval[] = data.pvs.map((pv, index) => ({
      pv: formatUciPv(fen, pv.moves.split(' ')),
      cp: pv.cp,
      mate: pv.mate,
      depth: data.depth,
      multiPv: index + 1,
    }));

    lines.sort(sortLines);
    const isWhiteToPlay = fen.split(' ')[1] === 'w';
    if (!isWhiteToPlay) lines.reverse();

    if (!lines.length) return { lines: [] };
    return { bestMove: lines[0].pv[0], lines: lines.slice(0, multiPv) };
  } catch {
    return { lines: [] };
  }
};

export interface LichessUser {
  id: string;
  username: string;
  title?: string;
  disabled?: boolean;
  perfs?: Record<string, { rating: number; games: number; prov?: boolean }>;
  profile?: { flag?: string };
}

export const fetchLichessUser = async (username: string): Promise<LichessUser> => {
  try {
    return await getJson<LichessUser>(`${LICHESS}/api/user/${encodeURIComponent(username.trim())}`);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) {
      throw new Error(`No Lichess account named "${username}".`);
    }
    throw error;
  }
};

export interface LichessPlayer {
  user?: { name: string; id: string; title?: string };
  rating?: number;
  aiLevel?: number;
}

export interface LichessGame {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  players: { white: LichessPlayer; black: LichessPlayer };
  winner?: 'white' | 'black';
  opening?: { eco: string; name: string; ply: number };
  moves?: string;
  pgn?: string;
  clock?: { initial: number; increment: number; totalTime: number };
  daysPerTurn?: number;
}

/**
 * Finished games of a user. `since`/`until` are creation timestamps in ms
 * (inclusive); `sort` defaults to newest first.
 */
export const fetchLichessGames = async (
  username: string,
  params: {
    since?: number;
    until?: number;
    max?: number;
    token?: string;
    sort?: 'dateDesc' | 'dateAsc';
    signal?: AbortSignal;
  } = {},
): Promise<LichessGame[]> => {
  const query = new URLSearchParams({
    max: String(params.max ?? 100),
    pgnInJson: 'true',
    clocks: 'true',
    opening: 'true',
    sort: params.sort ?? 'dateDesc',
    finished: 'true',
  });
  if (params.since) query.set('since', String(params.since));
  if (params.until) query.set('until', String(params.until));

  const res = await request(
    `${LICHESS}/api/games/user/${encodeURIComponent(username)}?${query.toString()}`,
    {
      timeoutMs: 120_000,
      signal: params.signal,
      headers: {
        Accept: 'application/x-ndjson',
        ...(params.token ? { Authorization: `Bearer ${params.token}` } : {}),
      },
    },
  );
  if (res.status === 429) throw new Error('Lichess is rate limiting requests. Try again in a minute.');
  if (!res.ok) throw new HttpError(`Could not load Lichess games (${res.status})`, res.status);

  const text = await res.text();
  return text
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as LichessGame);
};

export const fetchLichessGamePgn = async (gameId: string): Promise<string> => {
  const res = await request(`${LICHESS}/game/export/${encodeURIComponent(gameId)}?clocks=true`, {
    headers: { Accept: 'application/x-chess-pgn' },
  });
  if (!res.ok) throw new HttpError(`Could not load Lichess game ${gameId}`, res.status);
  return res.text();
};

/** Extracts the game id from a lichess.org URL like https://lichess.org/abcd1234/black */
export const parseLichessGameUrl = (input: string): string | null => {
  const match = /lichess\.org\/(?:game\/export\/)?([a-zA-Z0-9]{8})/.exec(input);
  return match ? match[1] : null;
};

/** Statuses of games that never really happened or are not over. */
export const LICHESS_UNFINISHED_STATUSES = ['created', 'started', 'aborted', 'noStart', 'unknownFinish'];

export const getLichessResult = (game: Pick<LichessGame, 'status' | 'winner'>): string => {
  if (game.winner) return game.winner === 'white' ? '1-0' : '0-1';
  if (LICHESS_UNFINISHED_STATUSES.includes(game.status)) return '*';
  // draw, stalemate, or a timeout against insufficient material
  return '1/2-1/2';
};

// ---- Opening explorer ------------------------------------------------------

export interface ExplorerMove {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
  game?: unknown;
}

export interface ExplorerResult {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMove[];
  opening?: { eco: string; name: string } | null;
}

const EXPLORER = 'https://explorer.lichess.ovh';

export const fetchMastersExplorer = (fen: string): Promise<ExplorerResult> =>
  getJson<ExplorerResult>(
    `${EXPLORER}/masters?fen=${encodeURIComponent(fen)}&moves=15&topGames=0`,
    { timeoutMs: 10_000 },
  );

export const LICHESS_SPEEDS = ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'] as const;
export const LICHESS_RATINGS = [1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] as const;

export class LichessAuthRequiredError extends Error {
  constructor() {
    super('Sign in with Lichess to use the Lichess games database.');
    this.name = 'LichessAuthRequiredError';
  }
}

export const fetchLichessExplorer = async (
  fen: string,
  params: { speeds: string[]; ratings: number[]; token?: string },
): Promise<ExplorerResult> => {
  const query = new URLSearchParams({
    variant: 'standard',
    fen,
    moves: '15',
    topGames: '0',
    recentGames: '0',
    speeds: params.speeds.join(','),
    ratings: params.ratings.join(','),
  });
  try {
    return await getJson<ExplorerResult>(`${EXPLORER}/lichess?${query.toString()}`, {
      timeoutMs: 10_000,
      headers: params.token ? { Authorization: `Bearer ${params.token}` } : undefined,
    });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) throw new LichessAuthRequiredError();
    throw error;
  }
};

// ---- OAuth (PKCE, no client secret) -----------------------------------------

export const LICHESS_OAUTH = {
  clientId: 'vichess',
  authorizationEndpoint: `${LICHESS}/oauth`,
  tokenEndpoint: `${LICHESS}/api/token`,
  revocationEndpoint: `${LICHESS}/api/token`,
};

export const fetchLichessAccount = (token: string): Promise<LichessUser> =>
  getJson<LichessUser>(`${LICHESS}/api/account`, {
    headers: { Authorization: `Bearer ${token}` },
  });

export const revokeLichessToken = async (token: string): Promise<void> => {
  await request(`${LICHESS}/api/token`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
};
