import { positionKey } from '@/lib/chess';
import {
  buildRepIndex,
  playUci,
  reachablePositions,
  ROOT_KEY,
  trainablePositions,
  type RepMove,
} from '@/lib/trainer/repertoire';
import { newCard, review, startOfDay, type CardState, type Grade } from '@/lib/trainer/srs';
import { getDb, now, randomId } from './database';

export interface Repertoire {
  id: string;
  name: string;
  color: 'w' | 'b';
  createdAt: number;
  updatedAt: number;
}

export interface RepertoireSummary extends Repertoire {
  moves: number;
  cards: number;
  due: number;
  newCards: number;
}

interface RepertoireRow {
  id: string;
  name: string;
  color: 'w' | 'b';
  created_at: number;
  updated_at: number;
}

const fromRow = (row: RepertoireRow): Repertoire => ({
  id: row.id,
  name: row.name,
  color: row.color,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function listRepertoires(): Promise<RepertoireSummary[]> {
  const db = await getDb();
  const t = now();
  const rows = await db.getAllAsync<
    RepertoireRow & { moves: number; cards: number; due: number; new_cards: number }
  >(
    `SELECT r.*,
       (SELECT COUNT(*) FROM rep_moves m WHERE m.repertoire_id = r.id) AS moves,
       (SELECT COUNT(*) FROM drill_cards c WHERE c.repertoire_id = r.id) AS cards,
       (SELECT COUNT(*) FROM drill_cards c WHERE c.repertoire_id = r.id
          AND (c.reps > 0 OR c.last_reviewed_at IS NOT NULL) AND c.due_at <= ?) AS due,
       (SELECT COUNT(*) FROM drill_cards c WHERE c.repertoire_id = r.id AND c.reps = 0 AND c.last_reviewed_at IS NULL) AS new_cards
     FROM repertoires r ORDER BY r.updated_at DESC`,
    t,
  );
  return rows.map((row) => ({
    ...fromRow(row),
    moves: row.moves,
    cards: row.cards,
    due: row.due,
    newCards: row.new_cards,
  }));
}

export async function getRepertoire(id: string): Promise<Repertoire | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RepertoireRow>('SELECT * FROM repertoires WHERE id = ?', id);
  return row ? fromRow(row) : null;
}

export async function createRepertoire(name: string, color: 'w' | 'b'): Promise<Repertoire> {
  const db = await getDb();
  const repertoire: Repertoire = {
    id: randomId(),
    name: name.trim() || (color === 'w' ? 'White repertoire' : 'Black repertoire'),
    color,
    createdAt: now(),
    updatedAt: now(),
  };
  await db.runAsync(
    'INSERT INTO repertoires (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    repertoire.id,
    repertoire.name,
    repertoire.color,
    repertoire.createdAt,
    repertoire.updatedAt,
  );
  return repertoire;
}

export async function renameRepertoire(id: string, name: string) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE repertoires SET name = ?, updated_at = ? WHERE id = ?',
    name.trim(),
    now(),
    id,
  );
}

export async function deleteRepertoire(id: string) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM rep_moves WHERE repertoire_id = ?', id);
    await db.runAsync('DELETE FROM drill_cards WHERE repertoire_id = ?', id);
    await db.runAsync('DELETE FROM drill_log WHERE repertoire_id = ?', id);
    await db.runAsync('DELETE FROM repertoires WHERE id = ?', id);
  });
}

interface RepMoveRow {
  repertoire_id: string;
  fen: string;
  uci: string;
  san: string;
  comment: string | null;
  created_at: number;
}

export async function getRepMoves(repertoireId: string): Promise<RepMove[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RepMoveRow>(
    'SELECT * FROM rep_moves WHERE repertoire_id = ? ORDER BY created_at ASC',
    repertoireId,
  );
  return rows.map((row) => ({
    repertoireId: row.repertoire_id,
    fen: row.fen,
    uci: row.uci,
    san: row.san,
    comment: row.comment ?? undefined,
    createdAt: row.created_at,
  }));
}

/** All repertoire moves of every repertoire (for insights and explorer marks). */
export async function getAllRepMoves(): Promise<RepMove[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RepMoveRow>('SELECT * FROM rep_moves');
  return rows.map((row) => ({
    repertoireId: row.repertoire_id,
    fen: row.fen,
    uci: row.uci,
    san: row.san,
    comment: row.comment ?? undefined,
    createdAt: row.created_at,
  }));
}

/**
 * Adds a line of moves (UCI) played from `startFen`. Returns how many moves
 * were new.
 */
export async function addLine(
  repertoireId: string,
  startFen: string,
  uciMoves: string[],
): Promise<number> {
  const db = await getDb();
  let added = 0;
  await db.withTransactionAsync(async () => {
    let fen = startFen;
    let t = now();
    for (const uci of uciMoves) {
      const next = playUci(fen, uci);
      if (!next) break;
      const result = await db.runAsync(
        'INSERT OR IGNORE INTO rep_moves (repertoire_id, fen, uci, san, created_at) VALUES (?, ?, ?, ?, ?)',
        repertoireId,
        positionKey(fen),
        uci,
        next.san,
        t++,
      );
      added += result.changes;
      fen = next.fen;
    }
    await db.runAsync('UPDATE repertoires SET updated_at = ? WHERE id = ?', now(), repertoireId);
  });
  await syncDrillCards(repertoireId);
  return added;
}

/** Removes a move and every move that is no longer reachable without it. */
export async function removeMove(repertoireId: string, fen: string, uci: string) {
  const db = await getDb();
  await db.runAsync(
    'DELETE FROM rep_moves WHERE repertoire_id = ? AND fen = ? AND uci = ?',
    repertoireId,
    positionKey(fen),
    uci,
  );
  const moves = await getRepMoves(repertoireId);
  const reachable = reachablePositions(buildRepIndex(moves));
  const orphans = moves.filter((move) => !reachable.has(move.fen));
  await db.withTransactionAsync(async () => {
    for (const orphan of orphans) {
      await db.runAsync(
        'DELETE FROM rep_moves WHERE repertoire_id = ? AND fen = ? AND uci = ?',
        repertoireId,
        orphan.fen,
        orphan.uci,
      );
    }
    await db.runAsync('UPDATE repertoires SET updated_at = ? WHERE id = ?', now(), repertoireId);
  });
  await syncDrillCards(repertoireId);
}

export async function setMoveComment(
  repertoireId: string,
  fen: string,
  uci: string,
  comment: string,
) {
  const db = await getDb();
  await db.runAsync(
    'UPDATE rep_moves SET comment = ? WHERE repertoire_id = ? AND fen = ? AND uci = ?',
    comment.trim() || null,
    repertoireId,
    positionKey(fen),
    uci,
  );
}

// ---- Drill cards ------------------------------------------------------------------

export interface DrillCard extends CardState {
  repertoireId: string;
  fen: string;
}

interface CardRow {
  repertoire_id: string;
  fen: string;
  due_at: number;
  interval_days: number;
  ease: number;
  reps: number;
  lapses: number;
  last_reviewed_at: number | null;
}

const cardFromRow = (row: CardRow): DrillCard => ({
  repertoireId: row.repertoire_id,
  fen: row.fen,
  dueAt: row.due_at,
  intervalDays: row.interval_days,
  ease: row.ease,
  reps: row.reps,
  lapses: row.lapses,
  lastReviewedAt: row.last_reviewed_at ?? undefined,
});

/** Keeps one card per position where the repertoire's side has to move. */
export async function syncDrillCards(repertoireId: string) {
  const repertoire = await getRepertoire(repertoireId);
  if (!repertoire) return;
  const db = await getDb();
  const moves = await getRepMoves(repertoireId);
  const wanted = new Set(trainablePositions(buildRepIndex(moves), repertoire.color));
  const existing = await db.getAllAsync<{ fen: string }>(
    'SELECT fen FROM drill_cards WHERE repertoire_id = ?',
    repertoireId,
  );
  const existingSet = new Set(existing.map((row) => row.fen));
  const t = now();
  const card = newCard(t);
  await db.withTransactionAsync(async () => {
    for (const fen of wanted) {
      if (existingSet.has(fen)) continue;
      await db.runAsync(
        'INSERT INTO drill_cards (repertoire_id, fen, due_at, interval_days, ease, reps, lapses) VALUES (?, ?, ?, ?, ?, ?, ?)',
        repertoireId,
        fen,
        card.dueAt,
        card.intervalDays,
        card.ease,
        card.reps,
        card.lapses,
      );
    }
    for (const fen of existingSet) {
      if (!wanted.has(fen)) {
        await db.runAsync(
          'DELETE FROM drill_cards WHERE repertoire_id = ? AND fen = ?',
          repertoireId,
          fen,
        );
      }
    }
  });
}

/** Cards to review now: due cards first, then new ones up to today's limit. */
export async function getDrillQueue(
  repertoireIds: string[],
  newPerDay: number,
): Promise<DrillCard[]> {
  if (!repertoireIds.length) return [];
  const db = await getDb();
  const t = now();
  const placeholders = repertoireIds.map(() => '?').join(', ');
  const due = await db.getAllAsync<CardRow>(
    `SELECT * FROM drill_cards WHERE repertoire_id IN (${placeholders})
       AND (reps > 0 OR last_reviewed_at IS NOT NULL) AND due_at <= ?
     ORDER BY due_at ASC LIMIT 200`,
    [...repertoireIds, t],
  );
  const introducedToday = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(DISTINCT repertoire_id || fen) AS n FROM drill_log
     WHERE repertoire_id IN (${placeholders}) AND at >= ?
       AND (repertoire_id || fen) NOT IN (
         SELECT repertoire_id || fen FROM drill_log WHERE at < ?
       )`,
    [...repertoireIds, startOfDay(t), startOfDay(t)],
  );
  const remainingNew = Math.max(0, newPerDay - (introducedToday?.n ?? 0));
  const fresh = remainingNew
    ? await db.getAllAsync<CardRow>(
        `SELECT * FROM drill_cards WHERE repertoire_id IN (${placeholders})
           AND reps = 0 AND last_reviewed_at IS NULL
         ORDER BY rowid ASC LIMIT ?`,
        [...repertoireIds, remainingNew],
      )
    : [];
  return [...due, ...fresh].map(cardFromRow);
}

export async function gradeCard(card: DrillCard, grade: Grade, playedUci?: string) {
  const db = await getDb();
  const t = now();
  const next = review(card, grade, t);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE drill_cards SET due_at = ?, interval_days = ?, ease = ?, reps = ?, lapses = ?, last_reviewed_at = ?
       WHERE repertoire_id = ? AND fen = ?`,
      next.dueAt,
      next.intervalDays,
      next.ease,
      next.reps,
      next.lapses,
      t,
      card.repertoireId,
      card.fen,
    );
    await db.runAsync(
      'INSERT INTO drill_log (repertoire_id, fen, correct, played_uci, at) VALUES (?, ?, ?, ?, ?)',
      card.repertoireId,
      card.fen,
      grade === 'again' ? 0 : 1,
      playedUci ?? null,
      t,
    );
  });
  return next;
}

export interface DrillStats {
  reviewedToday: number;
  correctToday: number;
  streakDays: number;
  totalReviews: number;
}

export async function getDrillStats(): Promise<DrillStats> {
  const db = await getDb();
  const t = now();
  const today = startOfDay(t);
  const row = await db.getFirstAsync<{ reviewed: number; correct: number | null; total: number }>(
    `SELECT
       (SELECT COUNT(*) FROM drill_log WHERE at >= ?) AS reviewed,
       (SELECT SUM(correct) FROM drill_log WHERE at >= ?) AS correct,
       (SELECT COUNT(*) FROM drill_log) AS total`,
    today,
    today,
  );
  const days = await db.getAllAsync<{ day: string }>(
    `SELECT DISTINCT date(at / 1000, 'unixepoch', 'localtime') AS day FROM drill_log ORDER BY day DESC LIMIT 400`,
  );
  // Consecutive local days with reviews, ending today (or yesterday).
  const reviewedDays = new Set(days.map((d) => d.day));
  const localDate = (ms: number) => {
    const date = new Date(ms);
    const pad = (n: number) => `0${n}`.slice(-2);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  };
  const previousDay = (dayStart: number) => startOfDay(dayStart - 12 * 60 * 60 * 1000);
  let streak = 0;
  let cursor = today;
  if (!reviewedDays.has(localDate(cursor))) cursor = previousDay(cursor);
  while (reviewedDays.has(localDate(cursor))) {
    streak++;
    cursor = previousDay(cursor);
  }
  return {
    reviewedToday: row?.reviewed ?? 0,
    correctToday: row?.correct ?? 0,
    streakDays: streak,
    totalReviews: row?.total ?? 0,
  };
}

export { ROOT_KEY };
