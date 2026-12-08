import { getPaddedNumber } from '@/lib/math';
import { getJson, HttpError } from './http';

const API = 'https://api.chess.com/pub';

export interface ChessComPlayerRef {
  username: string;
  rating: number;
  result?: string;
  title?: string;
}

export interface ChessComGame {
  uuid?: string;
  url: string;
  pgn?: string;
  white: ChessComPlayerRef;
  black: ChessComPlayerRef;
  time_control: string;
  time_class?: string;
  end_time: number;
  rated?: boolean;
  rules?: string;
  eco?: string;
  initial_setup?: string;
}

export interface ChessComProfile {
  username: string;
  player_id: number;
  avatar?: string;
  title?: string;
  name?: string;
  country?: string;
  url?: string;
}

const encodeUser = (username: string) => encodeURIComponent(username.trim().toLowerCase());

export const fetchChessComProfile = async (username: string): Promise<ChessComProfile> => {
  try {
    return await getJson<ChessComProfile>(`${API}/player/${encodeUser(username)}`);
  } catch (error) {
    if (error instanceof HttpError && (error.status === 404 || error.status === 410)) {
      throw new Error(`No Chess.com account named "${username}".`);
    }
    throw error;
  }
};

export interface ChessComStats {
  chess_rapid?: { last: { rating: number } };
  chess_blitz?: { last: { rating: number } };
  chess_bullet?: { last: { rating: number } };
  chess_daily?: { last: { rating: number } };
}

export const fetchChessComStats = (username: string): Promise<ChessComStats> =>
  getJson<ChessComStats>(`${API}/player/${encodeUser(username)}/stats`);

/** Monthly archive URLs, oldest first. */
export const fetchChessComArchives = async (
  username: string,
  signal?: AbortSignal,
): Promise<string[]> => {
  const data = await getJson<{ archives: string[] }>(
    `${API}/player/${encodeUser(username)}/games/archives`,
    { signal },
  );
  return data.archives ?? [];
};

export const archiveUrl = (username: string, year: number, month: number): string =>
  `${API}/player/${encodeUser(username)}/games/${year}/${getPaddedNumber(month)}`;

/** Parses ".../games/2024/05" into { year, month }. */
export const parseArchiveUrl = (url: string): { year: number; month: number } | null => {
  const match = /\/games\/(\d{4})\/(\d{2})$/.exec(url);
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
};

export const fetchChessComMonth = async (
  url: string,
  signal?: AbortSignal,
): Promise<ChessComGame[]> => {
  try {
    const data = await getJson<{ games: ChessComGame[] }>(url, { timeoutMs: 60_000, signal });
    return data.games ?? [];
  } catch (error) {
    // Months in the future / without games answer 404.
    if (error instanceof HttpError && error.status === 404) return [];
    throw error;
  }
};

export const fetchChessComAvatar = async (username: string): Promise<string | null> => {
  try {
    const profile = await fetchChessComProfile(username);
    return typeof profile.avatar === 'string' ? profile.avatar : null;
  } catch {
    return null;
  }
};

/** Extracts a game id from a chess.com game URL. */
export const parseChessComGameUrl = (
  input: string,
): { id: string; kind: 'live' | 'daily' } | null => {
  const match = /chess\.com\/(?:game\/)?(live|daily)\/(?:game\/)?(\d+)/.exec(input);
  return match ? { kind: match[1] as 'live' | 'daily', id: match[2] } : null;
};
