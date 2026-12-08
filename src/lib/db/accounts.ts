import { getDb, now, parseJson } from './database';

export type Platform = 'chesscom' | 'lichess';

export interface AccountRatings {
  bullet?: number;
  blitz?: number;
  rapid?: number;
  classical?: number;
  daily?: number;
}

export interface SyncState {
  /** chess.com: last fully imported month "YYYY/MM". */
  lastArchive?: string;
  /** Newest game timestamp (ms) already imported. */
  newestGameAt?: number;
  /** Oldest game timestamp (ms) already imported. */
  oldestGameAt?: number;
  /** chess.com: oldest month imported "YYYY/MM". */
  oldestArchive?: string;
  /** No older games to import. */
  reachedStart?: boolean;
}

export interface Account {
  id: string;
  platform: Platform;
  username: string;
  avatarUrl?: string;
  title?: string;
  ratings: AccountRatings;
  addedAt: number;
  lastSyncedAt?: number;
  syncState: SyncState;
  sortOrder: number;
}

interface AccountRow {
  id: string;
  platform: Platform;
  username: string;
  avatar_url: string | null;
  title: string | null;
  ratings: string | null;
  added_at: number;
  last_synced_at: number | null;
  sync_state: string | null;
  sort_order: number;
}

const fromRow = (row: AccountRow): Account => ({
  id: row.id,
  platform: row.platform,
  username: row.username,
  avatarUrl: row.avatar_url ?? undefined,
  title: row.title ?? undefined,
  ratings: parseJson<AccountRatings>(row.ratings, {}),
  addedAt: row.added_at,
  lastSyncedAt: row.last_synced_at ?? undefined,
  syncState: parseJson<SyncState>(row.sync_state, {}),
  sortOrder: row.sort_order,
});

export const accountId = (platform: Platform, username: string) =>
  `${platform}:${username.trim().toLowerCase()}`;

export const PLATFORM_LABELS: Record<Platform, string> = {
  chesscom: 'Chess.com',
  lichess: 'Lichess',
};

export async function listAccounts(): Promise<Account[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<AccountRow>(
    'SELECT * FROM accounts ORDER BY sort_order ASC, added_at ASC',
  );
  return rows.map(fromRow);
}

export async function getAccount(id: string): Promise<Account | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<AccountRow>('SELECT * FROM accounts WHERE id = ?', id);
  return row ? fromRow(row) : null;
}

export async function upsertAccount(
  account: Pick<Account, 'platform' | 'username'> & Partial<Account>,
): Promise<Account> {
  const db = await getDb();
  const id = accountId(account.platform, account.username);
  const existing = await getAccount(id);
  const maxOrder = await db.getFirstAsync<{ m: number | null }>(
    'SELECT MAX(sort_order) AS m FROM accounts',
  );
  const merged: Account = {
    id,
    platform: account.platform,
    username: account.username,
    avatarUrl: account.avatarUrl ?? existing?.avatarUrl,
    title: account.title ?? existing?.title,
    ratings: account.ratings ?? existing?.ratings ?? {},
    addedAt: existing?.addedAt ?? now(),
    lastSyncedAt: account.lastSyncedAt ?? existing?.lastSyncedAt,
    syncState: account.syncState ?? existing?.syncState ?? {},
    sortOrder: existing?.sortOrder ?? (maxOrder?.m ?? -1) + 1,
  };
  await db.runAsync(
    `INSERT OR REPLACE INTO accounts
      (id, platform, username, avatar_url, title, ratings, added_at, last_synced_at, sync_state, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    merged.id,
    merged.platform,
    merged.username,
    merged.avatarUrl ?? null,
    merged.title ?? null,
    JSON.stringify(merged.ratings),
    merged.addedAt,
    merged.lastSyncedAt ?? null,
    JSON.stringify(merged.syncState),
    merged.sortOrder,
  );
  return merged;
}

export async function updateSyncState(id: string, syncState: SyncState, syncedAt = now()) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE accounts SET sync_state = ?, last_synced_at = ? WHERE id = ?',
    JSON.stringify(syncState),
    syncedAt,
    id,
  );
}

export async function updateProfile(
  id: string,
  profile: { avatarUrl?: string; title?: string; ratings?: AccountRatings },
) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE accounts SET avatar_url = COALESCE(?, avatar_url), title = COALESCE(?, title), ratings = COALESCE(?, ratings) WHERE id = ?',
    profile.avatarUrl ?? null,
    profile.title ?? null,
    profile.ratings ? JSON.stringify(profile.ratings) : null,
    id,
  );
}

export async function removeAccount(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM accounts WHERE id = ?', id);
}

export async function reorderAccounts(ids: string[]) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < ids.length; i++) {
      await db.runAsync('UPDATE accounts SET sort_order = ? WHERE id = ?', i, ids[i]);
    }
  });
}
