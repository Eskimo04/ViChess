import { getPositionWinPercentage } from '@/lib/analysis/winPercentage';
import { MoveClassification, type PositionEval } from '@/types/chess';

/** Order of the rows in a review summary (Forced moves are left out). */
export const SUMMARY_CLASSIFICATIONS: MoveClassification[] = [
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Best,
  MoveClassification.Excellent,
  MoveClassification.Okay,
  MoveClassification.Opening,
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
];

export type ClassificationCounts = Record<MoveClassification, number>;

const emptyCounts = (): ClassificationCounts =>
  Object.fromEntries(Object.values(MoveClassification).map((value) => [value, 0])) as ClassificationCounts;

/**
 * Number of moves of each classification per side. `positions[i]` holds the
 * classification of the move that reached position i, played by `movers[i - 1]`.
 */
export const countClassifications = (
  positions: PositionEval[],
  movers: ('w' | 'b')[],
): { w: ClassificationCounts; b: ClassificationCounts } => {
  const counts = { w: emptyCounts(), b: emptyCounts() };
  for (let i = 1; i < positions.length; i++) {
    const classification = positions[i]?.moveClassification;
    const mover = movers[i - 1];
    if (classification && mover) counts[mover][classification]++;
  }
  return counts;
};

/** White's winning chances (0–100) of each position; 50 when unknown. */
export const winPercentages = (positions: PositionEval[]): number[] =>
  positions.map((position) => {
    const line = position?.lines[0];
    if (!line || (line.cp === undefined && line.mate === undefined)) return 50;
    return getPositionWinPercentage(position);
  });
