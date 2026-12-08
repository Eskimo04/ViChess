import type { IconName } from '@/components/ui/Icon';
import type { AccountRatings } from '@/lib/db/accounts';
import type { GameListItem, Speed, UserResult } from '@/lib/db/games';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", "12 Mar", "12 Mar 2023". */
export function formatRelativeTime(timestamp: number | undefined, now = Date.now()): string {
  if (!timestamp) return 'Never';
  const diff = now - timestamp;
  if (diff < MINUTE) return 'Just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  if (diff < 2 * DAY) return 'Yesterday';
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} days ago`;
  return formatDate(timestamp, now);
}

/** "12 Mar" in the current year, "12 Mar 2023" otherwise. */
export function formatDate(timestamp: number, now = Date.now()): string {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return sameYear ? day : `${day} ${date.getFullYear()}`;
}

/** Game date from the timestamp, or from the PGN "YYYY.MM.DD" header. */
export function gameDateLabel(game: Pick<GameListItem, 'playedAt' | 'date' | 'createdAt'>): string {
  if (game.playedAt) return formatRelativeTime(game.playedAt);
  const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(game.date ?? '');
  if (match) {
    const [, year, month, day] = match;
    return formatDate(new Date(Number(year), Number(month) - 1, Number(day)).getTime());
  }
  return formatDate(game.createdAt);
}

export const SPEED_LABELS: Record<Speed, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
  unknown: 'Other',
};

export const SPEED_ICONS: Record<Speed, IconName> = {
  bullet: { ios: 'bolt.fill', md: 'bolt' },
  blitz: { ios: 'flame.fill', md: 'local_fire_department' },
  rapid: { ios: 'timer', md: 'timer' },
  classical: { ios: 'hourglass', md: 'hourglass_top' },
  daily: { ios: 'sun.max.fill', md: 'wb_sunny' },
  unknown: { ios: 'clock', md: 'schedule' },
};

const DAY_SECONDS = 86_400;

/** "3" for 180 seconds, "1.5" for 90. */
const minutesLabel = (seconds: number) => `${Number((seconds / 60).toFixed(2))}`;

/**
 * Label of a PGN TimeControl header ("180+2", "600", "1/86400", "-"):
 * "3+2", "10 min", "30 sec", "15s+1", "1 day". Multi-period controls
 * ("40/7200:3600") show their first period.
 */
export function formatTimeControl(timeControl: string | undefined): string | undefined {
  if (!timeControl) return undefined;
  const daily = /^1\/(\d+)$/.exec(timeControl);
  if (daily) {
    const days = Math.max(1, Math.round(Number(daily[1]) / DAY_SECONDS));
    return days === 1 ? '1 day' : `${days} days`;
  }
  const firstPeriod = timeControl.split(':')[0].replace(/^\d+\//, '');
  const match = /^(\d+)(?:\+(\d+(?:\.\d+)?))?$/.exec(firstPeriod);
  if (!match) return undefined;
  const base = Number(match[1]);
  const increment = match[2] ? Number(match[2]) : 0;
  if (increment) return `${base > 0 && base < 60 ? `${base}s` : minutesLabel(base)}+${increment}`;
  if (base === 0) return undefined;
  return base < 60 ? `${base} sec` : `${minutesLabel(base)} min`;
}

export const RESULT_LABELS: Record<UserResult, string> = { win: 'Won', loss: 'Lost', draw: 'Draw' };

/** The user's perspective of a game, when known. */
export function gamePerspective(game: GameListItem) {
  const userColor = game.userColor;
  const opponent = userColor === 'b' ? game.white : game.black;
  const opponentElo = userColor === 'b' ? game.whiteElo : game.blackElo;
  const opponentTitle = userColor === 'b' ? game.whiteTitle : game.blackTitle;
  const userAccuracy = userColor === 'b' ? game.accuracyBlack : game.accuracyWhite;
  return { userColor, opponent, opponentElo, opponentTitle, userAccuracy };
}

export const formatAccuracy = (value: number | undefined): string | undefined =>
  value === undefined || !Number.isFinite(value) ? undefined : value.toFixed(1);

export const RATING_KEYS: (keyof AccountRatings)[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];

/** The account's ratings that exist, in a fixed order. */
export const listRatings = (ratings: AccountRatings): { speed: Speed; rating: number }[] =>
  RATING_KEYS.flatMap((key) => {
    const rating = ratings[key];
    return rating ? [{ speed: key as Speed, rating }] : [];
  });

export const pluralize = (count: number, singular: string, plural = `${singular}s`) =>
  `${count.toLocaleString()} ${count === 1 ? singular : plural}`;

/** Compact counts for tight spaces: 950, 12.3k, 4.1M. */
export function formatCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 10_000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (count < 999_500) return `${Math.round(count / 1000)}k`;
  if (count < 10_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `${Math.round(count / 1_000_000)}M`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** Message of an unknown error, for the UI. */
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'The request timed out. Check your connection.';
  }
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (/network request failed|failed to fetch|load failed|network error/i.test(raw)) {
    return 'No connection. Check your internet and try again.';
  }
  return raw || fallback;
}
