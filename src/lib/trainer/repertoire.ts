import { Chess } from 'chess.js';

import { DEFAULT_POSITION, positionKey, uciMoveParams } from '@/lib/chess';

export interface RepMove {
  repertoireId: string;
  /** Position key (FEN without move counters) before the move. */
  fen: string;
  uci: string;
  san: string;
  comment?: string;
  createdAt: number;
}

export type RepIndex = Map<string, RepMove[]>;

export const ROOT_KEY = positionKey(DEFAULT_POSITION);

export const buildRepIndex = (moves: RepMove[]): RepIndex => {
  const index: RepIndex = new Map();
  for (const move of moves) {
    const list = index.get(move.fen);
    if (list) list.push(move);
    else index.set(move.fen, [move]);
  }
  return index;
};

/** Full FEN reached by playing `uci` from a position key. */
export const playUci = (fen: string, uci: string): { fen: string; san: string } | null => {
  try {
    const game = new Chess(fen.split(' ').length === 4 ? `${fen} 0 1` : fen);
    const move = game.move(uciMoveParams(uci));
    return { fen: game.fen(), san: move.san };
  } catch {
    return null;
  }
};

/** Expands a 4-field position key into a full FEN chess.js accepts. */
export const keyToFen = (key: string): string => (key.split(' ').length === 4 ? `${key} 0 1` : key);

/**
 * Positions reachable from the root through repertoire moves. Used to drop
 * moves that become orphaned after a deletion.
 */
export const reachablePositions = (index: RepIndex, root = ROOT_KEY): Set<string> => {
  const seen = new Set<string>([root]);
  const queue = [root];
  while (queue.length) {
    const key = queue.shift()!;
    for (const move of index.get(key) ?? []) {
      const next = playUci(key, move.uci);
      if (!next) continue;
      const nextKey = positionKey(next.fen);
      if (!seen.has(nextKey)) {
        seen.add(nextKey);
        queue.push(nextKey);
      }
    }
  }
  return seen;
};

/** Shortest list of repertoire moves (UCI) from the root to `target`. */
export const findPathTo = (index: RepIndex, target: string, root = ROOT_KEY): string[] | null => {
  if (target === root) return [];
  const previous = new Map<string, { from: string; uci: string }>();
  const queue = [root];
  const seen = new Set([root]);
  while (queue.length) {
    const key = queue.shift()!;
    for (const move of index.get(key) ?? []) {
      const next = playUci(key, move.uci);
      if (!next) continue;
      const nextKey = positionKey(next.fen);
      if (seen.has(nextKey)) continue;
      seen.add(nextKey);
      previous.set(nextKey, { from: key, uci: move.uci });
      if (nextKey === target) {
        const path: string[] = [];
        let cursor = nextKey;
        while (cursor !== root) {
          const step = previous.get(cursor)!;
          path.unshift(step.uci);
          cursor = step.from;
        }
        return path;
      }
      queue.push(nextKey);
    }
  }
  return null;
};

/** Positions where the repertoire owner must answer (their color to move). */
export const trainablePositions = (index: RepIndex, color: 'w' | 'b'): string[] => {
  const reachable = reachablePositions(index);
  return [...index.keys()].filter(
    (key) => reachable.has(key) && key.split(' ')[1] === color && (index.get(key)?.length ?? 0) > 0,
  );
};

export interface RepStats {
  moves: number;
  yourPositions: number;
  /** Lines that end (no repertoire move after them). */
  leaves: number;
  maxDepth: number;
}

export const getRepStats = (index: RepIndex, color: 'w' | 'b'): RepStats => {
  let moves = 0;
  for (const list of index.values()) moves += list.length;
  let leaves = 0;
  let maxDepth = 0;
  const seen = new Set<string>([ROOT_KEY]);
  const queue: [string, number][] = [[ROOT_KEY, 0]];
  while (queue.length) {
    const [key, depth] = queue.shift()!;
    maxDepth = Math.max(maxDepth, depth);
    const children = index.get(key) ?? [];
    if (!children.length && depth > 0) leaves++;
    for (const move of children) {
      const next = playUci(key, move.uci);
      if (!next) continue;
      const nextKey = positionKey(next.fen);
      if (seen.has(nextKey)) continue;
      seen.add(nextKey);
      queue.push([nextKey, depth + 1]);
    }
  }
  return { moves, yourPositions: trainablePositions(index, color).length, leaves, maxDepth };
};

/** Parses PGN movetext (main line only) into UCI moves from the start position. */
export const pgnToUciLine = (pgn: string): string[] => {
  const game = new Chess();
  game.loadPgn(pgn.replace(/\r\n?/g, '\n').trim());
  return game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
};

/** Parses "1. e4 e5 2. Nf3" style SAN sequences. */
export const sanLineToUci = (sanLine: string, startFen = DEFAULT_POSITION): string[] => {
  const game = new Chess(startFen);
  const tokens = sanLine
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !['1-0', '0-1', '1/2-1/2', '*'].includes(token));
  const uci: string[] = [];
  for (const token of tokens) {
    const move = game.move(token);
    uci.push(move.from + move.to + (move.promotion ?? ''));
  }
  return uci;
};
