import {
  fetchChessComArchives,
  fetchChessComMonth,
  fetchChessComProfile,
  fetchChessComStats,
  parseArchiveUrl,
  type ChessComStats,
} from '@/lib/api/chesscom';
import { fetchLichessGames, fetchLichessUser, type LichessGame } from '@/lib/api/lichess';
import { getLichessAuth } from '@/lib/auth/lichessAuth';
import {
  getAccount,
  updateProfile,
  updateSyncState,
  upsertAccount,
  type Account,
  type AccountRatings,
  type Platform,
  type SyncState,
} from '@/lib/db/accounts';
import {
  addPersonalMoves,
  getUnindexedGames,
  removePersonalMoves,
  type PersonalGameMoves,
} from '@/lib/db/explorer';
import { deleteGame, getGame, insertGames } from '@/lib/db/games';
import { getPaddedNumber } from '@/lib/math';
import {
  importChessComGame,
  importLichessGame,
  incrementsFor,
  summarizePgn,
  toPersonalGameMoves,
  type ImportedGame,
  type ImportOwner,
} from './importers';

/** Months imported when a Chess.com account is first synced. */
const CHESSCOM_INITIAL_MONTHS = 3;
/** Months added by each "load older games". */
const CHESSCOM_MORE_MONTHS = 3;
/** Games imported when a Lichess account is first synced. */
const LICHESS_INITIAL_GAMES = 200;
/** Games added by each "load older games". */
const LICHESS_MORE_GAMES = 200;
/** Upper bound of new games fetched by one sync; the next sync continues. */
const LICHESS_MAX_PER_SYNC = 1000;
const LICHESS_PAGE = 100;

export interface SyncProgress {
  /** What is being imported, e.g. "March 2025" or "Games 101–200". */
  label: string;
  /** New games stored so far. */
  added: number;
  /** 0..1 when known. */
  fraction?: number;
}

export interface SyncOptions {
  onProgress?: (progress: SyncProgress) => void;
  signal?: AbortSignal;
}

export interface SyncOutcome {
  account: Account;
  /** New games stored. */
  added: number;
}

export class SyncCancelledError extends Error {
  constructor() {
    super('Sync cancelled.');
    this.name = 'AbortError';
  }
}

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new SyncCancelledError();
};

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// ---- Profiles --------------------------------------------------------------------

export interface PlatformProfile {
  /** Username with the platform's capitalisation. */
  username: string;
  avatarUrl?: string;
  title?: string;
  ratings: AccountRatings;
}

/** Accepts a username, "@name" or a profile link. */
export const parseUsernameInput = (input: string): string => {
  const trimmed = input.trim();
  const fromUrl = /(?:chess\.com\/member|lichess\.org\/@)\/([A-Za-z0-9_-]+)/i.exec(trimmed);
  if (fromUrl) return fromUrl[1];
  return trimmed.replace(/^@+/, '').replace(/\/+$/, '');
};

export const isValidUsername = (username: string) => /^[A-Za-z0-9_-]{2,30}$/.test(username);

const chessComRatings = (stats: ChessComStats): AccountRatings => ({
  bullet: stats.chess_bullet?.last?.rating,
  blitz: stats.chess_blitz?.last?.rating,
  rapid: stats.chess_rapid?.last?.rating,
  daily: stats.chess_daily?.last?.rating,
});

export async function fetchPlatformProfile(
  platform: Platform,
  username: string,
): Promise<PlatformProfile> {
  if (platform === 'chesscom') {
    const profile = await fetchChessComProfile(username);
    const stats = await fetchChessComStats(profile.username).catch((): ChessComStats => ({}));
    // The profile URL keeps the member's capitalisation (".../member/MagnusCarlsen").
    const fromUrl = profile.url?.split('/').filter(Boolean).pop();
    const display =
      fromUrl && fromUrl.toLowerCase() === profile.username.toLowerCase() ? fromUrl : profile.username;
    return {
      username: display,
      avatarUrl: typeof profile.avatar === 'string' ? profile.avatar : undefined,
      title: profile.title,
      ratings: chessComRatings(stats),
    };
  }

  const user = await fetchLichessUser(username);
  if (user.disabled) throw new Error(`The Lichess account "${username}" is closed.`);
  const perf = (key: string) => {
    const p = user.perfs?.[key];
    return p && p.games > 0 ? p.rating : undefined;
  };
  return {
    username: user.username,
    title: user.title,
    ratings: {
      bullet: perf('bullet'),
      blitz: perf('blitz'),
      rapid: perf('rapid'),
      classical: perf('classical'),
      daily: perf('correspondence'),
    },
  };
}

/** Checks the account exists and saves it (or refreshes it if already linked). */
export async function linkAccount(platform: Platform, input: string): Promise<Account> {
  const username = parseUsernameInput(input);
  if (!isValidUsername(username)) throw new Error('Enter a valid username.');
  const profile = await fetchPlatformProfile(platform, username);
  return upsertAccount({
    platform,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    title: profile.title,
    ratings: profile.ratings,
  });
}

export async function refreshProfile(account: Account): Promise<void> {
  const profile = await fetchPlatformProfile(account.platform, account.username);
  await updateProfile(account.id, {
    avatarUrl: profile.avatarUrl,
    title: profile.title,
    ratings: profile.ratings,
  });
}

// ---- Storing -----------------------------------------------------------------------

async function convertGames<T>(
  items: T[],
  convert: (item: T) => ImportedGame | null,
  signal?: AbortSignal,
): Promise<ImportedGame[]> {
  const out: ImportedGame[] = [];
  for (let i = 0; i < items.length; i++) {
    const imported = convert(items[i]);
    if (imported) out.push(imported);
    // Parsing PGNs is synchronous work; let the UI breathe between chunks.
    if (i % 20 === 19) {
      await yieldToUi();
      throwIfAborted(signal);
    }
  }
  return out;
}

/** Saves games and indexes their opening moves. Returns how many games were new. */
async function storeImported(games: ImportedGame[]): Promise<number> {
  if (!games.length) return 0;
  const added = await insertGames(games.map((game) => game.record));
  await addPersonalMoves(toPersonalGameMoves(games));
  return added;
}

// ---- Chess.com ---------------------------------------------------------------------

interface Archive {
  url: string;
  /** "YYYY/MM" (sorts chronologically as a string). */
  key: string;
  label: string;
}

const toArchive = (url: string): Archive | null => {
  const parsed = parseArchiveUrl(url);
  if (!parsed) return null;
  return {
    url,
    key: `${parsed.year}/${getPaddedNumber(parsed.month)}`,
    label: `${MONTH_NAMES[parsed.month - 1] ?? parsed.month} ${parsed.year}`,
  };
};

async function fetchArchives(account: Account, signal?: AbortSignal): Promise<Archive[]> {
  const urls = await fetchChessComArchives(account.username, signal);
  return urls
    .map(toArchive)
    .filter((archive): archive is Archive => !!archive)
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** Imports months, newest first. */
async function importMonths(
  account: Account,
  months: Archive[],
  options: SyncOptions,
): Promise<number> {
  const owner: ImportOwner = { accountId: account.id, username: account.username };
  let added = 0;
  for (let i = 0; i < months.length; i++) {
    throwIfAborted(options.signal);
    const month = months[i];
    options.onProgress?.({ label: month.label, added, fraction: i / months.length });
    const games = await fetchChessComMonth(month.url, options.signal);
    const imported = await convertGames(games, (game) => importChessComGame(game, owner), options.signal);
    added += await storeImported(imported);
  }
  options.onProgress?.({ label: 'Done', added, fraction: 1 });
  return added;
}

const minKey = (a: string | undefined, b: string | undefined) =>
  a === undefined ? b : b === undefined ? a : a < b ? a : b;

async function syncChessCom(account: Account, options: SyncOptions): Promise<number> {
  options.onProgress?.({ label: 'Checking for new games', added: 0 });
  const archives = await fetchArchives(account, options.signal);
  const state = account.syncState;
  const months = state.lastArchive
    ? // The last synced month may have gained games since; duplicates are ignored.
      archives.filter((archive) => archive.key >= state.lastArchive!)
    : archives.slice(-CHESSCOM_INITIAL_MONTHS);
  const added = await importMonths(account, [...months].reverse(), options);
  const oldestArchive = minKey(state.oldestArchive, months[0]?.key);
  const next: SyncState = {
    ...state,
    lastArchive: archives.at(-1)?.key ?? state.lastArchive,
    oldestArchive,
    reachedStart: !archives.length || oldestArchive === archives[0].key,
  };
  await updateSyncState(account.id, next);
  return added;
}

async function loadOlderChessCom(account: Account, options: SyncOptions): Promise<number> {
  const state = account.syncState;
  const archives = await fetchArchives(account, options.signal);
  const oldest = state.oldestArchive;
  const older = oldest ? archives.filter((archive) => archive.key < oldest) : [];
  const months = older.slice(-CHESSCOM_MORE_MONTHS);
  const added = await importMonths(account, [...months].reverse(), options);
  const oldestArchive = minKey(oldest, months[0]?.key);
  await updateSyncState(account.id, {
    ...state,
    oldestArchive,
    reachedStart: !archives.length || oldestArchive === archives[0].key,
  });
  return added;
}

// ---- Lichess -----------------------------------------------------------------------

async function lichessToken(account: Account): Promise<string | undefined> {
  const auth = await getLichessAuth();
  // Own games download faster with the owner's token.
  return auth && auth.userId === account.username.toLowerCase() ? auth.token : undefined;
}

interface LichessPageResult {
  added: number;
  /** Newest / oldest creation time among fetched games. */
  newest?: number;
  oldest?: number;
  /** True when the range has no more games. */
  exhausted: boolean;
}

/**
 * Walks a range of games page by page. `dateAsc` goes forward from `since`,
 * `dateDesc` goes back from `until`; either way there are no gaps.
 */
async function importLichessRange(
  account: Account,
  range: { since?: number; until?: number; limit: number; sort: 'dateAsc' | 'dateDesc' },
  options: SyncOptions,
): Promise<LichessPageResult> {
  const owner: ImportOwner = { accountId: account.id, username: account.username };
  const token = await lichessToken(account);
  let { since, until } = range;
  let fetched = 0;
  let added = 0;
  let newest: number | undefined;
  let oldest: number | undefined;
  let exhausted = false;

  while (fetched < range.limit) {
    throwIfAborted(options.signal);
    const max = Math.min(LICHESS_PAGE, range.limit - fetched);
    options.onProgress?.({
      label: `Games ${fetched + 1}–${fetched + max}`,
      added,
      fraction: fetched / range.limit,
    });
    const games: LichessGame[] = await fetchLichessGames(account.username, {
      since,
      until,
      max,
      token,
      sort: range.sort,
      signal: options.signal,
    });
    if (!games.length) {
      exhausted = true;
      break;
    }
    fetched += games.length;
    let pageNewest = -Infinity;
    let pageOldest = Infinity;
    for (const game of games) {
      pageNewest = Math.max(pageNewest, game.createdAt);
      pageOldest = Math.min(pageOldest, game.createdAt);
    }
    newest = Math.max(newest ?? -Infinity, pageNewest);
    oldest = Math.min(oldest ?? Infinity, pageOldest);
    const imported = await convertGames(games, (game) => importLichessGame(game, owner), options.signal);
    added += await storeImported(imported);
    if (games.length < max) {
      exhausted = true;
      break;
    }
    if (range.sort === 'dateAsc') since = pageNewest + 1;
    else until = pageOldest - 1;
  }
  options.onProgress?.({ label: 'Done', added, fraction: 1 });
  return { added, newest, oldest, exhausted };
}

async function syncLichess(account: Account, options: SyncOptions): Promise<number> {
  const state = account.syncState;
  if (!state.newestGameAt) {
    const result = await importLichessRange(
      account,
      { limit: LICHESS_INITIAL_GAMES, sort: 'dateDesc' },
      options,
    );
    await updateSyncState(account.id, {
      ...state,
      newestGameAt: result.newest,
      oldestGameAt: result.oldest,
      reachedStart: result.exhausted,
    });
    return result.added;
  }
  const result = await importLichessRange(
    account,
    { since: state.newestGameAt + 1, limit: LICHESS_MAX_PER_SYNC, sort: 'dateAsc' },
    options,
  );
  await updateSyncState(account.id, {
    ...state,
    newestGameAt: Math.max(state.newestGameAt, result.newest ?? 0),
  });
  return result.added;
}

async function loadOlderLichess(account: Account, options: SyncOptions): Promise<number> {
  const state = account.syncState;
  if (!state.oldestGameAt) return syncLichess(account, options);
  const result = await importLichessRange(
    account,
    { until: state.oldestGameAt - 1, limit: LICHESS_MORE_GAMES, sort: 'dateDesc' },
    options,
  );
  await updateSyncState(account.id, {
    ...state,
    oldestGameAt: Math.min(state.oldestGameAt, result.oldest ?? Infinity),
    reachedStart: result.exhausted,
  });
  return result.added;
}

// ---- Public API --------------------------------------------------------------------

const queues = new Map<string, Promise<unknown>>();
const runningSyncs = new Map<string, Promise<SyncOutcome>>();

/** Runs tasks of the same account one after another. */
function runExclusive<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  queues.set(key, next);
  next
    .finally(() => {
      if (queues.get(key) === next) queues.delete(key);
    })
    .catch(() => undefined);
  return next;
}

async function withFreshAccount(
  accountId: string,
  run: (account: Account) => Promise<number>,
): Promise<SyncOutcome> {
  const account = await getAccount(accountId);
  if (!account) throw new Error('This account is no longer linked.');
  const added = await run(account);
  const updated = (await getAccount(accountId)) ?? account;
  return { account: updated, added };
}

/** Imports new games of an account. Concurrent calls share one run. */
export function syncAccount(accountId: string, options: SyncOptions = {}): Promise<SyncOutcome> {
  const running = runningSyncs.get(accountId);
  if (running) return running;
  const task = runExclusive(accountId, () =>
    withFreshAccount(accountId, async (account) => {
      // A profile refresh failure should not block importing games.
      await refreshProfile(account).catch(() => undefined);
      return account.platform === 'chesscom'
        ? syncChessCom(account, options)
        : syncLichess(account, options);
    }),
  );
  runningSyncs.set(accountId, task);
  task
    .finally(() => {
      if (runningSyncs.get(accountId) === task) runningSyncs.delete(accountId);
    })
    .catch(() => undefined);
  return task;
}

/** Imports games older than the ones already imported. */
export function loadOlderGames(accountId: string, options: SyncOptions = {}): Promise<SyncOutcome> {
  return runExclusive(accountId, () =>
    withFreshAccount(accountId, (account) =>
      account.platform === 'chesscom'
        ? account.syncState.oldestArchive
          ? loadOlderChessCom(account, options)
          : syncChessCom(account, options)
        : loadOlderLichess(account, options),
    ),
  );
}

export const isSyncing = (accountId: string) => runningSyncs.has(accountId);

/** Runs a task once the account's running import (if any) has finished. */
export function afterAccountTasks<T>(accountId: string, task: () => Promise<T>): Promise<T> {
  return runExclusive(accountId, task);
}

/** Deletes a game, its review and its moves in the personal explorer. */
export async function removeGame(gameId: string): Promise<void> {
  const game = await getGame(gameId);
  if (!game) return;
  const summary = game.accountId && game.userColor ? summarizePgn(game.pgn) : null;
  if (summary) {
    await removePersonalMoves([
      {
        gameId: game.id,
        increments: incrementsFor(summary.moves, {
          accountId: game.accountId,
          userColor: game.userColor,
          speed: game.speed,
          result: game.result,
          playedAt: game.playedAt,
        }),
      },
    ]);
  }
  await deleteGame(game.id);
}

/**
 * Indexes games that are not in the personal explorer yet (after a rebuild, or
 * for PGNs assigned to an account). Returns how many games were processed.
 */
export async function indexPersonalExplorer(
  options: { accountId?: string; signal?: AbortSignal; onProgress?: (processed: number) => void } = {},
): Promise<number> {
  let processed = 0;
  for (let round = 0; round < 100_000; round++) {
    throwIfAborted(options.signal);
    const rows = await getUnindexedGames(options.accountId, 50);
    if (!rows.length) break;
    const batch: PersonalGameMoves[] = [];
    for (const row of rows) {
      const summary = summarizePgn(row.pgn);
      batch.push({
        gameId: row.id,
        increments: summary
          ? incrementsFor(summary.moves, {
              accountId: row.account_id,
              userColor: row.user_color,
              speed: row.speed,
              result: row.result,
              playedAt: row.played_at,
            })
          : [],
      });
    }
    await addPersonalMoves(batch);
    processed += rows.length;
    options.onProgress?.(processed);
    await yieldToUi();
  }
  return processed;
}
