import type { GameEval } from '@/types/chess';
import { getDb, now, parseJson, randomId } from './database';

export type GameSource = 'chesscom' | 'lichess' | 'pgn' | 'bot';
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | 'unknown';
export type UserResult = 'win' | 'loss' | 'draw';

export const SPEEDS: Speed[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];

export interface GameRecord {
  id: string;
  accountId: string | null;
  source: GameSource;
  pgn: string;
  event?: string;
  site?: string;
  date?: string;
  round?: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  whiteTitle?: string;
  blackTitle?: string;
  result: string;
  termination?: string;
  timeControl?: string;
  speed: Speed;
  eco?: string;
  opening?: string;
  url?: string;
  playedAt?: number;
  userColor?: 'w' | 'b';
  userResult?: UserResult;
  movesCount: number;
  /** First plies in UCI, space separated (standard start only). */
  openingLine?: string;
  createdAt: number;
}

export interface GameListItem extends GameRecord {
  analyzed: boolean;
  accuracyWhite?: number;
  accuracyBlack?: number;
}

interface GameRow {
  id: string;
  account_id: string | null;
  source: GameSource;
  pgn: string;
  event: string | null;
  site: string | null;
  date: string | null;
  round: string | null;
  white: string | null;
  black: string | null;
  white_elo: number | null;
  black_elo: number | null;
  white_title: string | null;
  black_title: string | null;
  result: string | null;
  termination: string | null;
  time_control: string | null;
  speed: Speed | null;
  eco: string | null;
  opening: string | null;
  url: string | null;
  played_at: number | null;
  user_color: 'w' | 'b' | null;
  user_result: UserResult | null;
  moves_count: number | null;
  opening_line: string | null;
  created_at: number;
  analyzed?: number | null;
  accuracy_white?: number | null;
  accuracy_black?: number | null;
}

const opt = <T>(value: T | null | undefined): T | undefined => value ?? undefined;

const fromRow = (row: GameRow): GameListItem => ({
  id: row.id,
  accountId: row.account_id,
  source: row.source,
  pgn: row.pgn,
  event: opt(row.event),
  site: opt(row.site),
  date: opt(row.date),
  round: opt(row.round),
  white: row.white ?? 'White',
  black: row.black ?? 'Black',
  whiteElo: opt(row.white_elo),
  blackElo: opt(row.black_elo),
  whiteTitle: opt(row.white_title),
  blackTitle: opt(row.black_title),
  result: row.result ?? '*',
  termination: opt(row.termination),
  timeControl: opt(row.time_control),
  speed: row.speed ?? 'unknown',
  eco: opt(row.eco),
  opening: opt(row.opening),
  url: opt(row.url),
  playedAt: opt(row.played_at),
  userColor: opt(row.user_color),
  userResult: opt(row.user_result),
  movesCount: row.moves_count ?? 0,
  openingLine: opt(row.opening_line),
  createdAt: row.created_at,
  analyzed: !!row.analyzed,
  accuracyWhite: opt(row.accuracy_white),
  accuracyBlack: opt(row.accuracy_black),
});

const COLUMNS = [
  'id',
  'account_id',
  'source',
  'pgn',
  'event',
  'site',
  'date',
  'round',
  'white',
  'black',
  'white_elo',
  'black_elo',
  'white_title',
  'black_title',
  'result',
  'termination',
  'time_control',
  'speed',
  'eco',
  'opening',
  'url',
  'played_at',
  'user_color',
  'user_result',
  'moves_count',
  'opening_line',
  'created_at',
];

const toParams = (game: GameRecord): (string | number | null)[] => [
  game.id,
  game.accountId,
  game.source,
  game.pgn,
  game.event ?? null,
  game.site ?? null,
  game.date ?? null,
  game.round ?? null,
  game.white,
  game.black,
  game.whiteElo ?? null,
  game.blackElo ?? null,
  game.whiteTitle ?? null,
  game.blackTitle ?? null,
  game.result,
  game.termination ?? null,
  game.timeControl ?? null,
  game.speed,
  game.eco ?? null,
  game.opening ?? null,
  game.url ?? null,
  game.playedAt ?? null,
  game.userColor ?? null,
  game.userResult ?? null,
  game.movesCount,
  game.openingLine ?? null,
  game.createdAt,
];

/** Inserts games; existing ids are left untouched. Returns how many were new. */
export async function insertGames(games: GameRecord[]): Promise<number> {
  if (!games.length) return 0;
  const db = await getDb();
  let inserted = 0;
  const placeholders = COLUMNS.map(() => '?').join(', ');
  await db.withTransactionAsync(async () => {
    const statement = await db.prepareAsync(
      `INSERT OR IGNORE INTO games (${COLUMNS.join(', ')}) VALUES (${placeholders})`,
    );
    try {
      for (const game of games) {
        const result = await statement.executeAsync(toParams(game));
        inserted += result.changes;
      }
    } finally {
      await statement.finalizeAsync();
    }
  });
  return inserted;
}

export async function saveGame(game: Omit<GameRecord, 'id' | 'createdAt'> & { id?: string }) {
  const record: GameRecord = {
    ...game,
    id: game.id ?? `local:${randomId()}`,
    createdAt: now(),
  };
  const db = await getDb();
  const placeholders = COLUMNS.map(() => '?').join(', ');
  await db.runAsync(
    `INSERT OR REPLACE INTO games (${COLUMNS.join(', ')}) VALUES (${placeholders})`,
    toParams(record),
  );
  return record.id;
}

const SELECT_LIST = `
  SELECT g.*, a.game_id IS NOT NULL AS analyzed, a.accuracy_white, a.accuracy_black
  FROM games g LEFT JOIN analyses a ON a.game_id = g.id`;

export async function getGame(id: string): Promise<GameListItem | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<GameRow>(`${SELECT_LIST} WHERE g.id = ?`, id);
  return row ? fromRow(row) : null;
}

export interface GameQuery {
  accountId?: string | null;
  /** Only games that belong to no account (pasted PGNs, games against the computer). */
  withoutAccount?: boolean;
  speed?: Speed;
  result?: UserResult;
  search?: string;
  analyzedOnly?: boolean;
  source?: GameSource;
  limit?: number;
  offset?: number;
}

const buildWhere = (query: GameQuery): { clause: string; params: (string | number)[] } => {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (query.withoutAccount) {
    where.push('g.account_id IS NULL');
  } else if (query.accountId) {
    where.push('g.account_id = ?');
    params.push(query.accountId);
  }
  if (query.speed) {
    where.push('g.speed = ?');
    params.push(query.speed);
  }
  if (query.result) {
    where.push('g.user_result = ?');
    params.push(query.result);
  }
  if (query.source) {
    where.push('g.source = ?');
    params.push(query.source);
  }
  if (query.analyzedOnly) where.push('a.game_id IS NOT NULL');
  if (query.search?.trim()) {
    const like = `%${query.search.trim()}%`;
    where.push('(g.white LIKE ? OR g.black LIKE ? OR g.opening LIKE ? OR g.event LIKE ?)');
    params.push(like, like, like, like);
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
};

export async function listGames(query: GameQuery = {}): Promise<GameListItem[]> {
  const db = await getDb();
  const { clause, params } = buildWhere(query);
  const sql = `${SELECT_LIST} ${clause}
    ORDER BY COALESCE(g.played_at, g.created_at) DESC
    LIMIT ? OFFSET ?`;
  const rows = await db.getAllAsync<GameRow>(sql, [...params, query.limit ?? 50, query.offset ?? 0]);
  return rows.map(fromRow);
}

/** Number of games matching the filters of `listGames` (limit and offset ignored). */
export async function countMatchingGames(query: GameQuery = {}): Promise<number> {
  const db = await getDb();
  const { clause, params } = buildWhere(query);
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM games g LEFT JOIN analyses a ON a.game_id = g.id ${clause}`,
    params,
  );
  return row?.n ?? 0;
}

export async function countGames(accountId?: string | null): Promise<number> {
  const db = await getDb();
  const row = accountId
    ? await db.getFirstAsync<{ n: number }>(
        'SELECT COUNT(*) AS n FROM games WHERE account_id = ?',
        accountId,
      )
    : await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM games');
  return row?.n ?? 0;
}

/** Number of games of each linked account. */
export async function countGamesByAccount(): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ account_id: string; n: number }>(
    'SELECT account_id, COUNT(*) AS n FROM games WHERE account_id IS NOT NULL GROUP BY account_id',
  );
  return Object.fromEntries(rows.map((row) => [row.account_id, row.n]));
}

export async function deleteGame(id: string) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM analyses WHERE game_id = ?', id);
    await db.runAsync('DELETE FROM games WHERE id = ?', id);
  });
}

export async function deleteGamesOfAccount(accountId: string) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'DELETE FROM analyses WHERE game_id IN (SELECT id FROM games WHERE account_id = ?)',
      accountId,
    );
    await db.runAsync(
      'DELETE FROM personal_indexed WHERE game_id IN (SELECT id FROM games WHERE account_id = ?)',
      accountId,
    );
    await db.runAsync('DELETE FROM games WHERE account_id = ?', accountId);
    await db.runAsync('DELETE FROM personal_moves WHERE account_id = ?', accountId);
  });
}

// ---- analyses ----------------------------------------------------------------

export async function saveAnalysis(gameId: string, gameEval: GameEval) {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO analyses (game_id, data, accuracy_white, accuracy_black, depth, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    gameId,
    JSON.stringify(gameEval),
    Number.isFinite(gameEval.accuracy.white) ? gameEval.accuracy.white : null,
    Number.isFinite(gameEval.accuracy.black) ? gameEval.accuracy.black : null,
    gameEval.settings.depth,
    now(),
  );
}

export async function getAnalysis(gameId: string): Promise<GameEval | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string }>(
    'SELECT data FROM analyses WHERE game_id = ?',
    gameId,
  );
  return row ? parseJson<GameEval | null>(row.data, null) : null;
}

export async function deleteAnalysis(gameId: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM analyses WHERE game_id = ?', gameId);
}

/** Analyses of an account's games, newest first (for insights). */
export async function listAnalysesForAccount(
  accountId: string,
  limit = 200,
): Promise<{ game: GameListItem; eval: GameEval }[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<GameRow & { data: string }>(
    `SELECT g.*, 1 AS analyzed, a.accuracy_white, a.accuracy_black, a.data
     FROM games g JOIN analyses a ON a.game_id = g.id
     WHERE g.account_id = ?
     ORDER BY COALESCE(g.played_at, g.created_at) DESC LIMIT ?`,
    accountId,
    limit,
  );
  return rows.flatMap((row) => {
    const gameEval = parseJson<GameEval | null>(row.data, null);
    return gameEval ? [{ game: fromRow(row), eval: gameEval }] : [];
  });
}

/**
 * Speed from a PGN TimeControl header: "180+2", "600", "1/259200" (daily)
 * or "40/7200:3600" (moves per period). Uses the Lichess estimate of
 * base + 40 × increment.
 */
export const speedFromTimeControl = (timeControl: string | undefined): Speed => {
  const match = /^(?:(\d+)\/)?(\d+)(?:\+(\d+(?:\.\d+)?))?$/.exec(timeControl?.split(':')[0] ?? '');
  if (!match) return 'unknown';
  const moves = match[1] ? Number(match[1]) : undefined;
  if (moves === 1) return 'daily';
  const base = Number(match[2]);
  const increment = match[3] ? Number(match[3]) : 0;
  const estimated = moves ? (base * 40) / moves : base + 40 * increment;
  if (estimated === 0) return 'unknown';
  if (estimated < 180) return 'bullet';
  if (estimated < 480) return 'blitz';
  if (estimated < 1500) return 'rapid';
  return 'classical';
};
