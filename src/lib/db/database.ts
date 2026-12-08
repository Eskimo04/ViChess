import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'vichess.db';

/**
 * Schema migrations, applied in order. Never edit a shipped migration; add a
 * new one instead (user_version tracks what has been applied).
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY NOT NULL,
    platform TEXT NOT NULL,
    username TEXT NOT NULL,
    avatar_url TEXT,
    title TEXT,
    ratings TEXT,
    added_at INTEGER NOT NULL,
    last_synced_at INTEGER,
    sync_state TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT,
    source TEXT NOT NULL,
    pgn TEXT NOT NULL,
    event TEXT,
    site TEXT,
    date TEXT,
    round TEXT,
    white TEXT,
    black TEXT,
    white_elo INTEGER,
    black_elo INTEGER,
    white_title TEXT,
    black_title TEXT,
    result TEXT,
    termination TEXT,
    time_control TEXT,
    speed TEXT,
    eco TEXT,
    opening TEXT,
    url TEXT,
    played_at INTEGER,
    user_color TEXT,
    user_result TEXT,
    moves_count INTEGER,
    opening_line TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS games_account_played ON games(account_id, played_at DESC);
  CREATE INDEX IF NOT EXISTS games_played ON games(played_at DESC);

  CREATE TABLE IF NOT EXISTS analyses (
    game_id TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    accuracy_white REAL,
    accuracy_black REAL,
    depth INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS position_evals (
    fen TEXT PRIMARY KEY NOT NULL,
    depth INTEGER NOT NULL,
    multipv INTEGER NOT NULL,
    data TEXT NOT NULL,
    engine TEXT,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS repertoires (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rep_moves (
    repertoire_id TEXT NOT NULL,
    fen TEXT NOT NULL,
    uci TEXT NOT NULL,
    san TEXT NOT NULL,
    comment TEXT,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (repertoire_id, fen, uci)
  );

  CREATE TABLE IF NOT EXISTS drill_cards (
    repertoire_id TEXT NOT NULL,
    fen TEXT NOT NULL,
    due_at INTEGER NOT NULL,
    interval_days REAL NOT NULL DEFAULT 0,
    ease REAL NOT NULL DEFAULT 2.5,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    last_reviewed_at INTEGER,
    PRIMARY KEY (repertoire_id, fen)
  );

  CREATE TABLE IF NOT EXISTS drill_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repertoire_id TEXT NOT NULL,
    fen TEXT NOT NULL,
    correct INTEGER NOT NULL,
    played_uci TEXT,
    at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS drill_log_at ON drill_log(at);

  CREATE TABLE IF NOT EXISTS explorer_cache (
    key TEXT PRIMARY KEY NOT NULL,
    data TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS personal_moves (
    account_id TEXT NOT NULL,
    color TEXT NOT NULL,
    speed TEXT NOT NULL,
    fen TEXT NOT NULL,
    uci TEXT NOT NULL,
    san TEXT NOT NULL,
    white INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    black INTEGER NOT NULL DEFAULT 0,
    last_played INTEGER,
    PRIMARY KEY (account_id, color, speed, fen, uci)
  );
  CREATE INDEX IF NOT EXISTS personal_moves_fen ON personal_moves(fen);

  CREATE TABLE IF NOT EXISTS personal_indexed (
    game_id TEXT PRIMARY KEY NOT NULL
  );
  `,
];

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase) {
  try {
    await db.execAsync('PRAGMA journal_mode = WAL;');
  } catch {
    // Not supported by every backend (web); the default journal works too.
  }
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const migration = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration);
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await migrate(db);
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export const now = () => Date.now();

export { randomId } from '@/lib/id';

export const parseJson = <T>(text: string | null | undefined, fallback: T): T => {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};
