import { getDb, parseJson } from '@/lib/db/database';
import type { Speed, UserResult } from '@/lib/db/games';
import { getAllRepMoves, listRepertoires } from '@/lib/db/repertoires';
import { getOpeningFamily } from '@/lib/openings';
import { buildRepIndex, type RepMove } from '@/lib/trainer/repertoire';
import type { GameEval, MoveClassification } from '@/types/chess';
import { findOpeningMistakes, walkRepertoire, type MoveRef } from './walk';

export interface InsightFilter {
  /** Accounts whose games are included (empty = none). */
  accountIds: string[];
  speeds?: Speed[];
  /** Only games played at or after this time (ms). */
  since?: number;
}

export interface ResultStats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

export const emptyStats = (): ResultStats => ({ games: 0, wins: 0, draws: 0, losses: 0 });

/** Points per game, 0..1. */
export const scoreOf = (stats: ResultStats): number =>
  stats.games ? (stats.wins + stats.draws / 2) / stats.games : 0;

const addResult = (stats: ResultStats, result: UserResult | null | undefined, count = 1) => {
  stats.games += count;
  if (result === 'win') stats.wins += count;
  else if (result === 'draw') stats.draws += count;
  else if (result === 'loss') stats.losses += count;
};

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** WHERE clause over `games g` for decided games of the filter. */
const whereFor = (filter: InsightFilter, extra: string[] = []) => {
  const where = ['g.user_color IS NOT NULL', 'g.user_result IS NOT NULL'];
  const params: (string | number)[] = [];
  if (filter.accountIds.length) {
    where.push(`g.account_id IN (${filter.accountIds.map(() => '?').join(', ')})`);
    params.push(...filter.accountIds);
  } else {
    where.push('0');
  }
  if (filter.speeds?.length) {
    where.push(`g.speed IN (${filter.speeds.map(() => '?').join(', ')})`);
    params.push(...filter.speeds);
  }
  if (filter.since) {
    where.push('g.played_at >= ?');
    params.push(filter.since);
  }
  return { sql: [...where, ...extra].join(' AND '), params };
};

const USER_ACCURACY = "CASE WHEN g.user_color = 'w' THEN a.accuracy_white ELSE a.accuracy_black END";

// ---- Overview ------------------------------------------------------------------------

export interface Overview {
  total: ResultStats;
  white: ResultStats;
  black: ResultStats;
  bySpeed: Partial<Record<Speed, ResultStats>>;
  /** Latest results, newest first. */
  recent: UserResult[];
  analyzed: number;
  averageAccuracy?: number;
}

export async function getOverview(filter: InsightFilter): Promise<Overview> {
  const db = await getDb();
  const { sql, params } = whereFor(filter);
  const rows = await db.getAllAsync<{
    user_color: 'w' | 'b';
    speed: Speed | null;
    user_result: UserResult;
    n: number;
  }>(
    `SELECT g.user_color, g.speed, g.user_result, COUNT(*) AS n FROM games g
     WHERE ${sql} GROUP BY g.user_color, g.speed, g.user_result`,
    params,
  );
  const overview: Overview = {
    total: emptyStats(),
    white: emptyStats(),
    black: emptyStats(),
    bySpeed: {},
    recent: [],
    analyzed: 0,
  };
  for (const row of rows) {
    addResult(overview.total, row.user_result, row.n);
    addResult(row.user_color === 'w' ? overview.white : overview.black, row.user_result, row.n);
    const speed = row.speed ?? 'unknown';
    overview.bySpeed[speed] ??= emptyStats();
    addResult(overview.bySpeed[speed]!, row.user_result, row.n);
  }
  const recent = await db.getAllAsync<{ user_result: UserResult }>(
    `SELECT g.user_result FROM games g WHERE ${sql}
     ORDER BY COALESCE(g.played_at, g.created_at) DESC LIMIT 20`,
    params,
  );
  overview.recent = recent.map((row) => row.user_result);
  const accuracy = await db.getFirstAsync<{ n: number; acc: number | null }>(
    `SELECT COUNT(*) AS n, AVG(${USER_ACCURACY}) AS acc
     FROM games g JOIN analyses a ON a.game_id = g.id WHERE ${sql}`,
    params,
  );
  overview.analyzed = accuracy?.n ?? 0;
  overview.averageAccuracy = accuracy?.acc ?? undefined;
  return overview;
}

// ---- Openings --------------------------------------------------------------------------

export interface OpeningStat extends ResultStats {
  name: string;
  color: 'w' | 'b';
  lastPlayed?: number;
  analyzed: number;
  /** Average accuracy in analysed games. */
  accuracy?: number;
}

export interface OpeningFamilyStat extends OpeningStat {
  variations: OpeningStat[];
}

export const UNKNOWN_OPENING = 'Unnamed opening';

export async function getOpeningStats(
  filter: InsightFilter,
  color?: 'w' | 'b',
): Promise<OpeningFamilyStat[]> {
  const db = await getDb();
  const { sql, params } = whereFor(filter, color ? ['g.user_color = ?'] : []);
  if (color) params.push(color);
  const rows = await db.getAllAsync<{
    opening: string | null;
    color: 'w' | 'b';
    games: number;
    wins: number;
    draws: number;
    losses: number;
    last_played: number | null;
    analyzed: number;
    accuracy: number | null;
  }>(
    `SELECT g.opening, g.user_color AS color, COUNT(*) AS games,
       SUM(CASE WHEN g.user_result = 'win' THEN 1 ELSE 0 END) AS wins,
       SUM(CASE WHEN g.user_result = 'draw' THEN 1 ELSE 0 END) AS draws,
       SUM(CASE WHEN g.user_result = 'loss' THEN 1 ELSE 0 END) AS losses,
       MAX(g.played_at) AS last_played,
       SUM(CASE WHEN a.game_id IS NULL THEN 0 ELSE 1 END) AS analyzed,
       AVG(${USER_ACCURACY}) AS accuracy
     FROM games g LEFT JOIN analyses a ON a.game_id = g.id
     WHERE ${sql}
     GROUP BY g.opening, g.user_color`,
    params,
  );

  const families = new Map<string, OpeningFamilyStat>();
  for (const row of rows) {
    const name = row.opening ?? UNKNOWN_OPENING;
    const variation: OpeningStat = {
      name,
      color: row.color,
      games: row.games,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      lastPlayed: row.last_played ?? undefined,
      analyzed: row.analyzed,
      accuracy: row.accuracy ?? undefined,
    };
    const familyName = row.opening ? getOpeningFamily(row.opening) : UNKNOWN_OPENING;
    const key = `${row.color}|${familyName}`;
    let family = families.get(key);
    if (!family) {
      family = { ...emptyStats(), name: familyName, color: row.color, analyzed: 0, variations: [] };
      families.set(key, family);
    }
    family.games += variation.games;
    family.wins += variation.wins;
    family.draws += variation.draws;
    family.losses += variation.losses;
    family.lastPlayed = Math.max(family.lastPlayed ?? 0, variation.lastPlayed ?? 0) || undefined;
    if (variation.accuracy !== undefined && variation.analyzed) {
      const total = (family.accuracy ?? 0) * family.analyzed + variation.accuracy * variation.analyzed;
      family.analyzed += variation.analyzed;
      family.accuracy = total / family.analyzed;
    }
    family.variations.push(variation);
  }
  const list = [...families.values()];
  for (const family of list) family.variations.sort((a, b) => b.games - a.games);
  return list.sort((a, b) => b.games - a.games);
}

// ---- Trends ------------------------------------------------------------------------------

export interface TrendPoint {
  t: number;
  value: number;
}

const downsample = (points: TrendPoint[], max: number): TrendPoint[] => {
  if (points.length <= max) return points;
  const step = points.length / max;
  const out: TrendPoint[] = [];
  for (let i = 0; i < max; i++) out.push(points[Math.floor(i * step)]);
  out[out.length - 1] = points[points.length - 1];
  return out;
};

/** The player's rating over time for one speed (from game records). */
export async function getRatingHistory(
  accountId: string,
  speed: Speed,
  maxPoints = 120,
): Promise<TrendPoint[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ t: number; rating: number | null }>(
    `SELECT g.played_at AS t, CASE WHEN g.user_color = 'w' THEN g.white_elo ELSE g.black_elo END AS rating
     FROM games g
     WHERE g.account_id = ? AND g.speed = ? AND g.played_at IS NOT NULL AND g.user_color IS NOT NULL
     ORDER BY g.played_at DESC LIMIT 1000`,
    accountId,
    speed,
  );
  const points = rows
    .filter((row) => typeof row.rating === 'number' && row.rating > 0)
    .map((row) => ({ t: row.t, value: row.rating! }))
    .reverse();
  return downsample(points, maxPoints);
}

/** Accuracy of analysed games over time. */
export async function getAccuracyHistory(filter: InsightFilter, maxPoints = 60): Promise<TrendPoint[]> {
  const db = await getDb();
  const { sql, params } = whereFor(filter);
  const rows = await db.getAllAsync<{ t: number; accuracy: number | null }>(
    `SELECT COALESCE(g.played_at, a.created_at) AS t, ${USER_ACCURACY} AS accuracy
     FROM games g JOIN analyses a ON a.game_id = g.id
     WHERE ${sql}
     ORDER BY t DESC LIMIT 300`,
    params,
  );
  const points = rows
    .filter((row) => typeof row.accuracy === 'number')
    .map((row) => ({ t: row.t, value: row.accuracy! }))
    .reverse();
  return downsample(points, maxPoints);
}

// ---- Repertoire vs. games ------------------------------------------------------------------

export interface PrepDeviation {
  fen: string;
  ply: number;
  played: MoveRef;
  expected: MoveRef[];
  /** Repertoires that cover this position. */
  repertoireIds: string[];
  stats: ResultStats;
  gameIds: string[];
  lastPlayed?: number;
}

export interface PrepGap {
  fen: string;
  ply: number;
  /** The opponent's unprepared move. */
  move: MoveRef;
  repertoireIds: string[];
  stats: ResultStats;
  gameIds: string[];
  lastPlayed?: number;
}

export interface PrepReport {
  color: 'w' | 'b';
  repertoireIds: string[];
  gamesChecked: number;
  followed: ResultStats;
  deviated: ResultStats;
  surprised: ResultStats;
  /** Average plies the games stayed inside the repertoire. */
  averageDepth: number;
  deviations: PrepDeviation[];
  gaps: PrepGap[];
}

const MAX_EXAMPLE_GAMES = 5;

/**
 * Compares the opening moves of recent games with the repertoires of each
 * color: where the player left their preparation, and which opponent moves
 * the repertoire does not answer yet.
 */
export async function getPrepReports(filter: InsightFilter, maxGames = 500): Promise<PrepReport[]> {
  const [repertoires, allMoves] = await Promise.all([listRepertoires(), getAllRepMoves()]);
  const db = await getDb();
  const reports: PrepReport[] = [];

  for (const color of ['w', 'b'] as const) {
    const ids = repertoires.filter((rep) => rep.color === color).map((rep) => rep.id);
    const moves = allMoves.filter((move) => ids.includes(move.repertoireId));
    if (!moves.length) continue;
    const index = buildRepIndex(dedupeMoves(moves));
    const owners = new Map<string, Set<string>>();
    for (const move of moves) {
      let set = owners.get(move.fen);
      if (!set) owners.set(move.fen, (set = new Set()));
      set.add(move.repertoireId);
    }
    const ownersOf = (fen: string) => [...(owners.get(fen) ?? [])];

    const { sql, params } = whereFor(filter, ['g.user_color = ?', 'g.opening_line IS NOT NULL']);
    const games = await db.getAllAsync<{
      id: string;
      user_result: UserResult;
      played_at: number | null;
      opening_line: string;
    }>(
      `SELECT g.id, g.user_result, g.played_at, g.opening_line FROM games g WHERE ${sql}
       ORDER BY COALESCE(g.played_at, g.created_at) DESC LIMIT ?`,
      [...params, color, maxGames],
    );

    const report: PrepReport = {
      color,
      repertoireIds: ids,
      gamesChecked: 0,
      followed: emptyStats(),
      deviated: emptyStats(),
      surprised: emptyStats(),
      averageDepth: 0,
      deviations: [],
      gaps: [],
    };
    const deviations = new Map<string, PrepDeviation>();
    const gaps = new Map<string, PrepGap>();
    let depthSum = 0;

    for (let i = 0; i < games.length; i++) {
      const game = games[i];
      const walk = walkRepertoire(index, color, game.opening_line.split(' ').filter(Boolean));
      report.gamesChecked++;
      if (walk.kind === 'followed') {
        depthSum += walk.plies;
        addResult(report.followed, game.user_result);
      } else if (walk.kind === 'deviation') {
        depthSum += walk.ply;
        addResult(report.deviated, game.user_result);
        const key = `${walk.fen}|${walk.played.uci}`;
        let entry = deviations.get(key);
        if (!entry) {
          entry = {
            fen: walk.fen,
            ply: walk.ply,
            played: walk.played,
            expected: walk.expected,
            repertoireIds: ownersOf(walk.fen),
            stats: emptyStats(),
            gameIds: [],
          };
          deviations.set(key, entry);
        }
        addResult(entry.stats, game.user_result);
        if (entry.gameIds.length < MAX_EXAMPLE_GAMES) entry.gameIds.push(game.id);
        entry.lastPlayed = Math.max(entry.lastPlayed ?? 0, game.played_at ?? 0) || undefined;
      } else {
        depthSum += walk.ply;
        addResult(report.surprised, game.user_result);
        const key = `${walk.fen}|${walk.move.uci}`;
        let entry = gaps.get(key);
        if (!entry) {
          entry = {
            fen: walk.fen,
            ply: walk.ply,
            move: walk.move,
            repertoireIds: ownersOf(walk.fen),
            stats: emptyStats(),
            gameIds: [],
          };
          gaps.set(key, entry);
        }
        addResult(entry.stats, game.user_result);
        if (entry.gameIds.length < MAX_EXAMPLE_GAMES) entry.gameIds.push(game.id);
        entry.lastPlayed = Math.max(entry.lastPlayed ?? 0, game.played_at ?? 0) || undefined;
      }
      if (i % 25 === 24) await yieldToUi();
    }

    report.averageDepth = report.gamesChecked ? depthSum / report.gamesChecked : 0;
    const byFrequency = <T extends { stats: ResultStats; lastPlayed?: number }>(a: T, b: T) =>
      b.stats.games - a.stats.games || (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0);
    report.deviations = [...deviations.values()].sort(byFrequency);
    report.gaps = [...gaps.values()].sort(byFrequency);
    reports.push(report);
  }
  return reports;
}

/** The same move can sit in several repertoires of one color. */
const dedupeMoves = (moves: RepMove[]): RepMove[] => {
  const seen = new Set<string>();
  return moves.filter((move) => {
    const key = `${move.fen}|${move.uci}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// ---- Opening mistakes from analysed games ---------------------------------------------------

export interface OpeningMistake {
  fen: string;
  ply: number;
  color: 'w' | 'b';
  played: MoveRef;
  best?: MoveRef;
  /** Worst classification seen for this move. */
  classification: MoveClassification;
  count: number;
  averageLoss: number;
  gameIds: string[];
  lastPlayed?: number;
}

const SEVERITY: Record<string, number> = { inaccuracy: 1, mistake: 2, blunder: 3 };

export async function getOpeningMistakes(
  filter: InsightFilter,
  options: { maxPly?: number; maxGames?: number } = {},
): Promise<OpeningMistake[]> {
  const maxPly = options.maxPly ?? 24;
  const db = await getDb();
  const { sql, params } = whereFor(filter, ['g.opening_line IS NOT NULL']);
  const rows = await db.getAllAsync<{
    id: string;
    user_color: 'w' | 'b';
    played_at: number | null;
    opening_line: string;
    data: string;
  }>(
    `SELECT g.id, g.user_color, g.played_at, g.opening_line, a.data
     FROM games g JOIN analyses a ON a.game_id = g.id
     WHERE ${sql}
     ORDER BY COALESCE(g.played_at, g.created_at) DESC LIMIT ?`,
    [...params, options.maxGames ?? 150],
  );

  const mistakes = new Map<string, OpeningMistake & { lossSum: number }>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const gameEval = parseJson<GameEval | null>(row.data, null);
    if (!gameEval?.positions?.length) continue;
    const hits = findOpeningMistakes(
      gameEval,
      row.opening_line.split(' ').filter(Boolean),
      row.user_color,
      maxPly,
    );
    for (const hit of hits) {
      const key = `${hit.fen}|${hit.played.uci}`;
      let entry = mistakes.get(key);
      if (!entry) {
        entry = {
          fen: hit.fen,
          ply: hit.ply,
          color: row.user_color,
          played: hit.played,
          best: hit.best,
          classification: hit.classification,
          count: 0,
          averageLoss: 0,
          lossSum: 0,
          gameIds: [],
        };
        mistakes.set(key, entry);
      }
      entry.count++;
      entry.lossSum += hit.loss;
      entry.averageLoss = entry.lossSum / entry.count;
      if ((SEVERITY[hit.classification] ?? 0) > (SEVERITY[entry.classification] ?? 0)) {
        entry.classification = hit.classification;
      }
      entry.best ??= hit.best;
      if (entry.gameIds.length < MAX_EXAMPLE_GAMES) entry.gameIds.push(row.id);
      entry.lastPlayed = Math.max(entry.lastPlayed ?? 0, row.played_at ?? 0) || undefined;
    }
    if (i % 10 === 9) await yieldToUi();
  }
  return [...mistakes.values()]
    .map(({ lossSum: _lossSum, ...mistake }) => mistake)
    .sort((a, b) => b.count - a.count || b.averageLoss - a.averageLoss);
}
