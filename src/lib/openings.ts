import { openings } from '@/data/openings';

let byPlacement: Map<string, string> | null = null;

const getIndex = (): Map<string, string> => {
  if (!byPlacement) {
    byPlacement = new Map();
    for (const opening of openings) {
      // Keep the first name, like Chesskit's `openings.find`.
      if (!byPlacement.has(opening.fen)) byPlacement.set(opening.fen, opening.name);
    }
  }
  return byPlacement;
};

/** Opening name for a FEN (or board placement), if it is a named position. */
export const getOpeningName = (fenOrPlacement: string): string | undefined =>
  getIndex().get(fenOrPlacement.split(' ')[0]);

/** Name of the last named position along a list of FENs. */
export const getLastOpeningName = (fens: string[]): string | undefined => {
  for (let i = fens.length - 1; i >= 0; i--) {
    const name = getOpeningName(fens[i]);
    if (name) return name;
  }
  return undefined;
};

/** "Sicilian Defense: Najdorf Variation" -> "Sicilian Defense" */
export const getOpeningFamily = (name: string): string => name.split(':')[0].trim();
