import { getDb } from './database';

export interface StorageStats {
  games: number;
  analyses: number;
  cachedEvals: number;
  repertoires: number;
  repertoireMoves: number;
  personalIndexed: number;
  explorerCache: number;
  /** Database size in bytes, when the backend reports it. */
  bytes?: number;
}

const count = async (table: string): Promise<number> => {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
  return row?.n ?? 0;
};

export async function getStorageStats(): Promise<StorageStats> {
  const [games, analyses, cachedEvals, repertoires, repertoireMoves, personalIndexed, explorerCache] =
    await Promise.all([
      count('games'),
      count('analyses'),
      count('position_evals'),
      count('repertoires'),
      count('rep_moves'),
      count('personal_indexed'),
      count('explorer_cache'),
    ]);
  let bytes: number | undefined;
  try {
    const db = await getDb();
    const pages = await db.getFirstAsync<{ page_count: number }>('PRAGMA page_count');
    const size = await db.getFirstAsync<{ page_size: number }>('PRAGMA page_size');
    if (pages && size) bytes = pages.page_count * size.page_size;
  } catch {
    bytes = undefined;
  }
  return { games, analyses, cachedEvals, repertoires, repertoireMoves, personalIndexed, explorerCache, bytes };
}

const ALL_TABLES = [
  'analyses',
  'games',
  'accounts',
  'position_evals',
  'drill_log',
  'drill_cards',
  'rep_moves',
  'repertoires',
  'explorer_cache',
  'personal_moves',
  'personal_indexed',
];

/** Deletes every game, account, repertoire and cache. Settings are kept. */
export async function deleteAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const table of ALL_TABLES) {
      await db.runAsync(`DELETE FROM ${table}`);
    }
  });
  try {
    await db.execAsync('VACUUM');
  } catch {
    // Not every backend can vacuum; the space is reused anyway.
  }
}

/** Gives the space of deleted rows back to the system. */
export async function compactDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync('VACUUM');
}
