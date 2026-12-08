import { positionKey } from '@/lib/chess';
import { getDb, now, parseJson } from './database';

// ---- Remote explorer cache ------------------------------------------------------

export async function getCachedExplorer<T>(key: string, maxAgeMs: number): Promise<T | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ data: string; fetched_at: number }>(
      'SELECT data, fetched_at FROM explorer_cache WHERE key = ?',
      key,
    );
    if (!row || now() - row.fetched_at > maxAgeMs) return null;
    return parseJson<T | null>(row.data, null);
  } catch {
    return null;
  }
}

/** Any cached copy regardless of age (used when offline). */
export async function getStaleExplorer<T>(key: string): Promise<T | null> {
  return getCachedExplorer<T>(key, Number.MAX_SAFE_INTEGER);
}

export async function putCachedExplorer(key: string, data: unknown) {
  try {
    const db = await getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO explorer_cache (key, data, fetched_at) VALUES (?, ?, ?)',
      key,
      JSON.stringify(data),
      now(),
    );
  } catch {
    // best effort
  }
}

export async function clearExplorerCache() {
  const db = await getDb();
  await db.runAsync('DELETE FROM explorer_cache');
}

// ---- Personal explorer -------------------------------------------------------------

export interface PersonalMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  lastPlayed?: number;
}

export interface PersonalIncrement {
  accountId: string;
  color: 'w' | 'b';
  speed: string;
  fen: string;
  uci: string;
  san: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  playedAt?: number;
}

export interface PersonalGameMoves {
  gameId: string;
  increments: PersonalIncrement[];
}

/**
 * Adds games to the personal explorer. Idempotent: a game that is already
 * indexed is skipped, so its moves are never counted twice.
 * Returns how many games were newly indexed.
 */
export async function addPersonalMoves(games: PersonalGameMoves[]): Promise<number> {
  if (!games.length) return 0;
  const db = await getDb();
  let indexed = 0;
  await db.withTransactionAsync(async () => {
    const mark = await db.prepareAsync('INSERT OR IGNORE INTO personal_indexed (game_id) VALUES (?)');
    const upsert = await db.prepareAsync(
      `INSERT INTO personal_moves (account_id, color, speed, fen, uci, san, white, draws, black, last_played)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (account_id, color, speed, fen, uci) DO UPDATE SET
         white = white + excluded.white,
         draws = draws + excluded.draws,
         black = black + excluded.black,
         last_played = MAX(COALESCE(last_played, 0), COALESCE(excluded.last_played, 0))`,
    );
    try {
      for (const game of games) {
        const marked = await mark.executeAsync([game.gameId]);
        if (!marked.changes) continue;
        indexed += 1;
        for (const inc of game.increments) {
          await upsert.executeAsync([
            inc.accountId,
            inc.color,
            inc.speed,
            inc.fen,
            inc.uci,
            inc.san,
            inc.result === '1-0' ? 1 : 0,
            inc.result === '1/2-1/2' ? 1 : 0,
            inc.result === '0-1' ? 1 : 0,
            inc.playedAt ?? null,
          ]);
        }
      }
    } finally {
      await mark.finalizeAsync();
      await upsert.finalizeAsync();
    }
  });
  return indexed;
}

/** Takes games out of the personal explorer (the reverse of addPersonalMoves). */
export async function removePersonalMoves(games: PersonalGameMoves[]): Promise<void> {
  if (!games.length) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const unmark = await db.prepareAsync('DELETE FROM personal_indexed WHERE game_id = ?');
    const decrement = await db.prepareAsync(
      `UPDATE personal_moves SET
         white = MAX(0, white - ?), draws = MAX(0, draws - ?), black = MAX(0, black - ?)
       WHERE account_id = ? AND color = ? AND speed = ? AND fen = ? AND uci = ?`,
    );
    try {
      for (const game of games) {
        const unmarked = await unmark.executeAsync([game.gameId]);
        if (!unmarked.changes) continue;
        for (const inc of game.increments) {
          await decrement.executeAsync([
            inc.result === '1-0' ? 1 : 0,
            inc.result === '1/2-1/2' ? 1 : 0,
            inc.result === '0-1' ? 1 : 0,
            inc.accountId,
            inc.color,
            inc.speed,
            inc.fen,
            inc.uci,
          ]);
        }
      }
    } finally {
      await unmark.finalizeAsync();
      await decrement.finalizeAsync();
    }
    await db.runAsync('DELETE FROM personal_moves WHERE white + draws + black <= 0');
  });
}

export async function countPersonalIndexed(accountIds?: string[]): Promise<number> {
  const db = await getDb();
  if (!accountIds?.length) {
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM personal_indexed');
    return row?.n ?? 0;
  }
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM personal_indexed p JOIN games g ON g.id = p.game_id
     WHERE g.account_id IN (${accountIds.map(() => '?').join(', ')})`,
    accountIds,
  );
  return row?.n ?? 0;
}

export interface PersonalQuery {
  accountIds: string[];
  /** Color the account played. */
  color?: 'w' | 'b';
  speeds?: string[];
}

export async function getPersonalMoves(
  fen: string,
  query: PersonalQuery,
): Promise<PersonalMoveStat[]> {
  if (!query.accountIds.length) return [];
  const db = await getDb();
  const where = ['fen = ?', `account_id IN (${query.accountIds.map(() => '?').join(', ')})`];
  const params: (string | number)[] = [positionKey(fen), ...query.accountIds];
  if (query.color) {
    where.push('color = ?');
    params.push(query.color);
  }
  if (query.speeds?.length) {
    where.push(`speed IN (${query.speeds.map(() => '?').join(', ')})`);
    params.push(...query.speeds);
  }
  const rows = await db.getAllAsync<{
    uci: string;
    san: string;
    white: number;
    draws: number;
    black: number;
    last_played: number | null;
  }>(
    `SELECT uci, MAX(san) AS san, SUM(white) AS white, SUM(draws) AS draws, SUM(black) AS black,
            MAX(last_played) AS last_played
     FROM personal_moves WHERE ${where.join(' AND ')}
     GROUP BY uci ORDER BY (SUM(white) + SUM(draws) + SUM(black)) DESC`,
    params,
  );
  return rows.map((row) => ({
    uci: row.uci,
    san: row.san,
    white: row.white,
    draws: row.draws,
    black: row.black,
    lastPlayed: row.last_played ?? undefined,
  }));
}

export async function getUnindexedGames(accountId: string | undefined, limit: number) {
  const db = await getDb();
  const params: (string | number)[] = [];
  let filter = 'g.account_id IS NOT NULL AND g.user_color IS NOT NULL';
  if (accountId) {
    filter += ' AND g.account_id = ?';
    params.push(accountId);
  }
  params.push(limit);
  return db.getAllAsync<{
    id: string;
    account_id: string;
    user_color: 'w' | 'b';
    speed: string | null;
    pgn: string;
    result: string | null;
    played_at: number | null;
  }>(
    `SELECT g.id, g.account_id, g.user_color, g.speed, g.pgn, g.result, g.played_at
     FROM games g LEFT JOIN personal_indexed p ON p.game_id = g.id
     WHERE ${filter} AND p.game_id IS NULL
     LIMIT ?`,
    params,
  );
}

export async function resetPersonalExplorer() {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM personal_moves');
    await db.runAsync('DELETE FROM personal_indexed');
  });
}
