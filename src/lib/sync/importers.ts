import { Chess } from 'chess.js';

import type { ChessComGame } from '@/lib/api/chesscom';
import {
  getLichessResult,
  LICHESS_UNFINISHED_STATUSES,
  type LichessGame,
  type LichessPlayer,
} from '@/lib/api/lichess';
import { moveToUci, normalizePgn, positionKey } from '@/lib/chess';
import type { PersonalGameMoves, PersonalIncrement } from '@/lib/db/explorer';
import { speedFromTimeControl, type GameRecord, type Speed, type UserResult } from '@/lib/db/games';
import { randomId } from '@/lib/id';
import { getOpeningName } from '@/lib/openings';

/** Plies of each game that go into the personal explorer. */
export const PERSONAL_EXPLORER_PLIES = 30;
/** Plies scanned for the opening name. */
const OPENING_SCAN_PLIES = 40;

type DecidedResult = PersonalIncrement['result'];
const DECIDED_RESULTS: readonly string[] = ['1-0', '0-1', '1/2-1/2'];
export const isDecidedResult = (result: string | null | undefined): result is DecidedResult =>
  !!result && DECIDED_RESULTS.includes(result);

export interface ImportedGame {
  record: GameRecord;
  /** Personal-explorer moves of the game (empty when not applicable). */
  increments: PersonalIncrement[];
}

export const userResultFor = (result: string, color?: 'w' | 'b'): UserResult | undefined => {
  if (!color) return undefined;
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return color === 'w' ? 'win' : 'loss';
  if (result === '0-1') return color === 'b' ? 'win' : 'loss';
  return undefined;
};

type ExplorerMove = Pick<PersonalIncrement, 'fen' | 'uci' | 'san'>;

export interface PgnSummary {
  movesCount: number;
  opening?: string;
  headers: Record<string, string>;
  /** Moves of the first plies, only for games from the standard start. */
  moves: ExplorerMove[];
  isStandardStart: boolean;
}

/** One pass over a PGN: headers, move count, opening name and explorer moves. */
export const summarizePgn = (pgn: string): PgnSummary | null => {
  const game = new Chess();
  try {
    game.loadPgn(normalizePgn(pgn));
  } catch {
    return null;
  }
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(game.getHeaders())) {
    if (typeof value === 'string') headers[key] = value;
  }
  const isStandardStart = !headers.FEN && (!headers.SetUp || headers.SetUp === '0');
  const history = game.history({ verbose: true });
  let opening: string | undefined;
  const moves: ExplorerMove[] = [];
  if (isStandardStart) {
    const limit = Math.min(history.length, OPENING_SCAN_PLIES);
    for (let index = 0; index < limit; index++) {
      const move = history[index];
      opening = getOpeningName(move.after) ?? opening;
      if (index < PERSONAL_EXPLORER_PLIES) {
        moves.push({ fen: positionKey(move.before), uci: moveToUci(move), san: move.san });
      }
    }
  }
  return { movesCount: history.length, opening, headers, moves, isStandardStart };
};

/** Explorer increments of a game played by an account. */
export const incrementsFor = (
  moves: ExplorerMove[],
  game: {
    accountId?: string | null;
    userColor?: 'w' | 'b' | null;
    speed?: string | null;
    result?: string | null;
    playedAt?: number | null;
  },
): PersonalIncrement[] => {
  const { accountId, userColor, result } = game;
  if (!accountId || !userColor || !isDecidedResult(result)) return [];
  return moves.map((move) => ({
    ...move,
    accountId,
    color: userColor,
    speed: game.speed ?? 'unknown',
    result,
    playedAt: game.playedAt ?? undefined,
  }));
};

const finishImport = (record: GameRecord, summary: PgnSummary): ImportedGame => ({
  record: {
    ...record,
    openingLine: summary.moves.map((move) => move.uci).join(' ') || undefined,
  },
  increments: incrementsFor(summary.moves, record),
});

export const toPersonalGameMoves = (games: ImportedGame[]): PersonalGameMoves[] =>
  games.map((game) => ({ gameId: game.record.id, increments: game.increments }));

const chessComSpeed = (timeClass: string | undefined, timeControl: string): Speed => {
  if (timeClass === 'bullet' || timeClass === 'blitz' || timeClass === 'rapid' || timeClass === 'daily') {
    return timeClass;
  }
  return speedFromTimeControl(timeControl);
};

export interface ImportOwner {
  /** Linked account the game belongs to, if any. */
  accountId: string | null;
  /** Username whose side becomes `userColor`. */
  username?: string;
}

/** Game ids are scoped by account so two linked accounts can share a game. */
const gameId = (platform: 'chesscom' | 'lichess', id: string, owner: ImportOwner) =>
  owner.accountId ? `${owner.accountId}:${id}` : `${platform}:${id}`;

export const importChessComGame = (game: ChessComGame, owner: ImportOwner): ImportedGame | null => {
  if (!game.pgn || (game.rules && game.rules !== 'chess')) return null;
  const summary = summarizePgn(game.pgn);
  if (!summary || !summary.isStandardStart) return null;
  const { headers } = summary;
  const me = owner.username?.toLowerCase();
  const userColor = !me
    ? undefined
    : game.white?.username?.toLowerCase() === me
      ? 'w'
      : game.black?.username?.toLowerCase() === me
        ? 'b'
        : undefined;
  const result = headers.Result && headers.Result !== '?' ? headers.Result : '*';
  const id = game.uuid || game.url.split('/').pop() || String(game.end_time);
  const record: GameRecord = {
    id: gameId('chesscom', id, owner),
    accountId: owner.accountId,
    source: 'chesscom',
    pgn: normalizePgn(game.pgn),
    event: headers.Event,
    site: 'Chess.com',
    date: headers.Date,
    round: headers.Round,
    white: game.white?.username || headers.White || 'White',
    black: game.black?.username || headers.Black || 'Black',
    whiteElo: game.white?.rating || undefined,
    blackElo: game.black?.rating || undefined,
    whiteTitle: game.white?.title,
    blackTitle: game.black?.title,
    result,
    termination: headers.Termination,
    timeControl: game.time_control || undefined,
    speed: chessComSpeed(game.time_class, game.time_control),
    eco: headers.ECO,
    opening: summary.opening,
    url: game.url,
    playedAt: game.end_time ? game.end_time * 1000 : undefined,
    userColor,
    userResult: userResultFor(result, userColor),
    movesCount: summary.movesCount,
    createdAt: Date.now(),
  };
  return finishImport(record, summary);
};

const lichessSpeed = (speed: string): Speed => {
  switch (speed) {
    case 'ultraBullet':
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
      return 'rapid';
    case 'classical':
      return 'classical';
    case 'correspondence':
      return 'daily';
    default:
      return 'unknown';
  }
};

const lichessName = (player: LichessPlayer, fallback: string) =>
  player.user?.name ?? (player.aiLevel ? `Stockfish level ${player.aiLevel}` : fallback);

export const importLichessGame = (game: LichessGame, owner: ImportOwner): ImportedGame | null => {
  if (game.variant !== 'standard' || !game.pgn) return null;
  if (LICHESS_UNFINISHED_STATUSES.includes(game.status)) return null;
  const summary = summarizePgn(game.pgn);
  if (!summary || !summary.isStandardStart) return null;
  const { headers } = summary;
  const me = owner.username?.toLowerCase();
  const white = game.players.white;
  const black = game.players.black;
  const whiteName = lichessName(white, 'White');
  const blackName = lichessName(black, 'Black');
  const userColor = !me
    ? undefined
    : white.user?.id === me || whiteName.toLowerCase() === me
      ? 'w'
      : black.user?.id === me || blackName.toLowerCase() === me
        ? 'b'
        : undefined;
  const result =
    headers.Result && headers.Result !== '*' && headers.Result !== '?'
      ? headers.Result
      : getLichessResult(game);
  const record: GameRecord = {
    id: gameId('lichess', game.id, owner),
    accountId: owner.accountId,
    source: 'lichess',
    pgn: normalizePgn(game.pgn),
    event: headers.Event,
    site: 'Lichess',
    date: headers.UTCDate ?? headers.Date,
    round: headers.Round,
    white: whiteName,
    black: blackName,
    whiteElo: white.rating,
    blackElo: black.rating,
    whiteTitle: white.user?.title,
    blackTitle: black.user?.title,
    result,
    termination: headers.Termination,
    // Stored like a PGN TimeControl header; formatted for display.
    timeControl: game.clock
      ? `${game.clock.initial}+${game.clock.increment}`
      : game.daysPerTurn
        ? `1/${game.daysPerTurn * 86_400}`
        : '-',
    speed: lichessSpeed(game.speed),
    eco: game.opening?.eco ?? headers.ECO,
    opening: summary.opening ?? game.opening?.name,
    url: `https://lichess.org/${game.id}`,
    playedAt: game.lastMoveAt ?? game.createdAt,
    userColor,
    userResult: userResultFor(result, userColor),
    movesCount: summary.movesCount,
    createdAt: Date.now(),
  };
  return finishImport(record, summary);
};

const parseElo = (value?: string) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const parsePgnDate = (date?: string): number | undefined => {
  const match = date ? /^(\d{4})\.(\d{2}|\?\?)\.(\d{2}|\?\?)$/.exec(date) : null;
  if (!match) return undefined;
  const month = match[2] === '??' ? 1 : Number(match[2]);
  const day = match[3] === '??' ? 1 : Number(match[3]);
  const time = new Date(Number(match[1]), month - 1, day, 12).getTime();
  return Number.isFinite(time) ? time : undefined;
};

/** A game pasted, opened from a file or played in the app. */
export const importPgnGame = (
  pgn: string,
  options: {
    id?: string;
    accountId?: string | null;
    userColor?: 'w' | 'b';
    source?: GameRecord['source'];
  } = {},
): ImportedGame | null => {
  const summary = summarizePgn(pgn);
  if (!summary) return null;
  const { headers } = summary;
  const result = headers.Result && headers.Result !== '?' ? headers.Result : '*';
  const site = headers.Site && headers.Site !== '?' ? headers.Site : undefined;
  const record: GameRecord = {
    id: options.id ?? `local:${randomId()}`,
    accountId: options.accountId ?? null,
    source: options.source ?? 'pgn',
    pgn: normalizePgn(pgn),
    event: headers.Event && headers.Event !== '?' ? headers.Event : undefined,
    site,
    date: headers.Date,
    round: headers.Round,
    white: headers.White && headers.White !== '?' ? headers.White : 'White',
    black: headers.Black && headers.Black !== '?' ? headers.Black : 'Black',
    whiteElo: parseElo(headers.WhiteElo),
    blackElo: parseElo(headers.BlackElo),
    whiteTitle: headers.WhiteTitle,
    blackTitle: headers.BlackTitle,
    result,
    termination: headers.Termination,
    timeControl: headers.TimeControl,
    speed: speedFromTimeControl(headers.TimeControl),
    eco: headers.ECO,
    opening: summary.opening ?? headers.Opening,
    url: headers.Link ?? (site?.startsWith('http') ? site : undefined),
    playedAt: parsePgnDate(headers.UTCDate ?? headers.Date),
    userColor: options.userColor,
    userResult: userResultFor(result, options.userColor),
    movesCount: summary.movesCount,
    createdAt: Date.now(),
  };
  return finishImport(record, summary);
};

/** Splits a file with several PGN games into single games. */
export const splitPgnGames = (text: string): string[] => {
  const lines = normalizePgn(text).split('\n');
  const games: string[] = [];
  let current: string[] = [];
  let seenMoves = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[') && seenMoves) {
      games.push(current.join('\n').trim());
      current = [];
      seenMoves = false;
    }
    if (trimmed && !trimmed.startsWith('[') && !trimmed.startsWith('%')) seenMoves = true;
    current.push(line);
  }
  const last = current.join('\n').trim();
  if (last) games.push(last);
  return games.filter(Boolean);
};
