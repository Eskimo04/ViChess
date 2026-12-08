import { positionKey } from '@/lib/chess';
import type { PositionEval } from '@/types/chess';
import { getDb, now, parseJson } from './database';

interface EvalRow {
  depth: number;
  multipv: number;
  data: string;
  engine: string | null;
}

/** A stored evaluation at least as deep and wide as requested, if any. */
export async function getCachedEval(
  fen: string,
  minDepth: number,
  minMultiPv: number,
  engineLabel?: string,
): Promise<PositionEval | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<EvalRow>(
      'SELECT depth, multipv, data, engine FROM position_evals WHERE fen = ?',
      positionKey(fen),
    );
    if (!row || row.depth < minDepth || row.multipv < minMultiPv) return null;
    if (engineLabel && row.engine && row.engine !== engineLabel) return null;
    const stored = parseJson<PositionEval | null>(row.data, null);
    if (!stored?.lines.length) return null;
    return { ...stored, lines: stored.lines.slice(0, minMultiPv) };
  } catch {
    return null;
  }
}

/** Stores an evaluation unless a deeper one is already stored. */
export async function saveEval(
  fen: string,
  positionEval: PositionEval,
  multiPv: number,
  engineLabel: string,
) {
  const depth = positionEval.lines[0]?.depth ?? 0;
  if (!positionEval.lines.length || depth <= 0) return;
  try {
    const db = await getDb();
    const key = positionKey(fen);
    const existing = await db.getFirstAsync<EvalRow>(
      'SELECT depth, multipv, data, engine FROM position_evals WHERE fen = ?',
      key,
    );
    if (
      existing &&
      existing.engine === engineLabel &&
      existing.depth >= depth &&
      existing.multipv >= multiPv
    ) {
      return;
    }
    const data: PositionEval = { bestMove: positionEval.bestMove, lines: positionEval.lines };
    await db.runAsync(
      'INSERT OR REPLACE INTO position_evals (fen, depth, multipv, data, engine, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      key,
      depth,
      multiPv,
      JSON.stringify(data),
      engineLabel,
      now(),
    );
  } catch {
    // The cache is best effort.
  }
}

export async function clearEvalCache() {
  const db = await getDb();
  await db.runAsync('DELETE FROM position_evals');
}

export async function countCachedEvals(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM position_evals');
  return row?.n ?? 0;
}
