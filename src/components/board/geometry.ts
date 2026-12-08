import { Chess, type Square } from 'chess.js';

import type { PieceCode } from '@/theme/pieces';

export type Orientation = 'w' | 'b';

export const FILES = 'abcdefgh';

/** Top-left corner of a square, in points. */
export const squareToPoint = (square: string, orientation: Orientation, size: number) => {
  const file = square.charCodeAt(0) - 97;
  const rank = square.charCodeAt(1) - 49;
  return orientation === 'w'
    ? { x: file * size, y: (7 - rank) * size }
    : { x: (7 - file) * size, y: rank * size };
};

/** Square under a point (board coordinates), or null outside the board. */
export function pointToSquare(
  x: number,
  y: number,
  orientation: Orientation,
  size: number,
): Square | null {
  'worklet';
  const col = Math.floor(x / size);
  const row = Math.floor(y / size);
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  const file = orientation === 'w' ? col : 7 - col;
  const rank = orientation === 'w' ? 7 - row : row;
  return (String.fromCharCode(97 + file) + String(rank + 1)) as Square;
}

export const isLightSquare = (square: string) =>
  (square.charCodeAt(0) - 97 + (square.charCodeAt(1) - 49)) % 2 === 1;

/** Pieces of a FEN by square ("e4" -> "wP"). */
export const parsePlacement = (fen: string): Map<Square, PieceCode> => {
  const map = new Map<Square, PieceCode>();
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      const square = (String.fromCharCode(97 + file) + String(8 - r)) as Square;
      map.set(square, `${color}${ch.toUpperCase()}` as PieceCode);
      file += 1;
    }
  });
  return map;
};

const distance = (a: string, b: string) =>
  Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(a.charCodeAt(1) - b.charCodeAt(1));

/** A pawn on its 7th rank and a piece of the same color on the next rank, one file apart at most. */
const isPromotionPair = (
  pawnSquare: string,
  pawnCode: PieceCode,
  pieceSquare: string,
  pieceCode: PieceCode,
) => {
  if (pawnCode[1] !== 'P' || pieceCode[1] === 'P' || pieceCode[1] === 'K') return false;
  if (pawnCode[0] !== pieceCode[0]) return false;
  const ranks = pawnCode[0] === 'w' ? ['7', '8'] : ['2', '1'];
  return (
    pawnSquare[1] === ranks[0] &&
    pieceSquare[1] === ranks[1] &&
    Math.abs(pawnSquare.charCodeAt(0) - pieceSquare.charCodeAt(0)) <= 1
  );
};

/**
 * Pieces that moved between two positions: destination square -> origin.
 * Works for single moves, castling, promotions, take-backs and short jumps;
 * large changes (a new game) return nothing so the board just redraws.
 */
export const diffPositions = (
  prev: Map<Square, PieceCode>,
  next: Map<Square, PieceCode>,
): Map<Square, Square> => {
  const removed: [Square, PieceCode][] = [];
  const added: [Square, PieceCode][] = [];
  for (const [square, code] of prev) if (next.get(square) !== code) removed.push([square, code]);
  for (const [square, code] of next) if (prev.get(square) !== code) added.push([square, code]);
  const moves = new Map<Square, Square>();
  if (added.length > 6) return moves;
  const used = new Set<Square>();
  for (const [to, code] of added) {
    let best: Square | null = null;
    for (const [from, removedCode] of removed) {
      if (removedCode !== code || used.has(from)) continue;
      if (!best || distance(from, to) < distance(best, to)) best = from;
    }
    if (best) {
      used.add(best);
      moves.set(to, best);
    }
  }
  // A pawn that became a piece (or the reverse when going back a move).
  for (const [to, code] of added) {
    if (moves.has(to)) continue;
    const match = removed.find(
      ([from, removedCode]) =>
        !used.has(from) &&
        (isPromotionPair(from, removedCode, to, code) || isPromotionPair(to, code, from, removedCode)),
    );
    if (match) {
      used.add(match[0]);
      moves.set(to, match[0]);
    }
  }
  return moves;
};

/** A piece on the board with an id that follows it from move to move. */
export interface BoardPiece {
  id: string;
  square: Square;
  code: PieceCode;
}

/**
 * Carries piece ids over to the next position: pieces that moved keep
 * their id (so they slide), untouched pieces stay as they are, and new
 * pieces get an id made unique by `version`.
 */
export const reconcilePieces = (
  prev: BoardPiece[],
  next: Map<Square, PieceCode>,
  version: number,
): BoardPiece[] => {
  const prevBySquare = new Map(prev.map((piece) => [piece.square, piece]));
  const prevPlacement = new Map(prev.map((piece) => [piece.square, piece.code]));
  const moves = diffPositions(prevPlacement, next);
  const result: BoardPiece[] = [];
  for (const [square, code] of next) {
    const origin = moves.get(square);
    const moved = origin ? prevBySquare.get(origin) : undefined;
    if (moved) {
      result.push(moved.square === square && moved.code === code ? moved : { id: moved.id, square, code });
      continue;
    }
    const same = prevBySquare.get(square);
    if (same && same.code === code) {
      result.push(same);
      continue;
    }
    result.push({ id: `${square}${code}${version}`, square, code });
  }
  return result;
};

export const initialPieces = (placement: Map<Square, PieceCode>): BoardPiece[] =>
  [...placement].map(([square, code]) => ({ id: `${square}${code}0`, square, code }));

export interface LegalTarget {
  to: Square;
  capture: boolean;
  promotion: boolean;
}

export interface LegalInfo {
  turn: 'w' | 'b';
  targets: Map<Square, LegalTarget[]>;
  /** King square of the side to move when it is in check. */
  check: Square | null;
}

export const getLegalInfo = (fen: string): LegalInfo => {
  const targets = new Map<Square, LegalTarget[]>();
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { turn: 'w', targets, check: null };
  }
  for (const move of chess.moves({ verbose: true })) {
    const list = targets.get(move.from) ?? [];
    // Promotions appear once per piece type; keep one target per square.
    if (!list.some((target) => target.to === move.to)) {
      list.push({ to: move.to, capture: !!move.captured, promotion: !!move.promotion });
    }
    targets.set(move.from, list);
  }
  let check: Square | null = null;
  if (chess.inCheck()) {
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const piece of row) {
        if (piece && piece.type === 'k' && piece.color === turn) check = piece.square;
      }
    }
  }
  return { turn: chess.turn(), targets, check };
};

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

const PROMOTION_ORDER: PromotionPiece[] = ['q', 'n', 'r', 'b'];

/** Where each promotion choice is drawn: a column from the square toward the center. */
export const promotionChoices = (square: string, orientation: Orientation, squareSize: number) => {
  const point = squareToPoint(square, orientation, squareSize);
  const downward = point.y < squareSize * 4;
  return PROMOTION_ORDER.map((piece, index) => ({
    piece,
    x: point.x,
    y: downward ? point.y + index * squareSize : point.y - index * squareSize,
  }));
};

/** The promotion choice under a point of the board, if any. */
export const promotionChoiceAt = (
  x: number,
  y: number,
  square: string,
  orientation: Orientation,
  squareSize: number,
): PromotionPiece | null =>
  promotionChoices(square, orientation, squareSize).find(
    (choice) =>
      x >= choice.x && x < choice.x + squareSize && y >= choice.y && y < choice.y + squareSize,
  )?.piece ?? null;

/** Whether a move between two squares is a knight jump (drawn as an L). */
export const isKnightJump = (from: string, to: string) => {
  const df = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
  const dr = Math.abs(from.charCodeAt(1) - to.charCodeAt(1));
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
};
