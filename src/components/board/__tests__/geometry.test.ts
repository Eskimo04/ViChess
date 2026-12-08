import { describe, expect, it } from '@jest/globals';
import { Chess } from 'chess.js';

import {
  diffPositions,
  getLegalInfo,
  initialPieces,
  parsePlacement,
  pointToSquare,
  promotionChoiceAt,
  promotionChoices,
  reconcilePieces,
  squareToPoint,
} from '../geometry';

const after = (fen: string, ...moves: string[]) => {
  const chess = new Chess(fen);
  for (const move of moves) chess.move(move);
  return chess.fen();
};

const START = new Chess().fen();

describe('board geometry', () => {
  it('maps squares to points and back for both orientations', () => {
    for (const orientation of ['w', 'b'] as const) {
      for (const square of ['a1', 'h8', 'e4', 'd5', 'b7']) {
        const point = squareToPoint(square, orientation, 40);
        expect(pointToSquare(point.x + 5, point.y + 5, orientation, 40)).toBe(square);
      }
    }
    expect(squareToPoint('a8', 'w', 40)).toEqual({ x: 0, y: 0 });
    expect(squareToPoint('h1', 'b', 40)).toEqual({ x: 0, y: 0 });
    expect(pointToSquare(-1, 10, 'w', 40)).toBeNull();
    expect(pointToSquare(10, 320, 'w', 40)).toBeNull();
  });

  it('parses piece placement', () => {
    const placement = parsePlacement(START);
    expect(placement.size).toBe(32);
    expect(placement.get('e1')).toBe('wK');
    expect(placement.get('d8')).toBe('bQ');
    expect(placement.get('e4')).toBeUndefined();
  });

  it('finds the moved piece, including castling and captures', () => {
    const simple = diffPositions(parsePlacement(START), parsePlacement(after(START, 'e4')));
    expect([...simple]).toEqual([['e4', 'e2']]);

    const beforeCastle = after(START, 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5');
    const castled = diffPositions(parsePlacement(beforeCastle), parsePlacement(after(beforeCastle, 'O-O')));
    expect(castled.get('g1')).toBe('e1');
    expect(castled.get('f1')).toBe('h1');

    const beforeCapture = after(START, 'e4', 'd5');
    const capture = diffPositions(parsePlacement(beforeCapture), parsePlacement(after(beforeCapture, 'exd5')));
    expect([...capture]).toEqual([['d5', 'e4']]);
  });

  it('treats a promotion (and its take-back) as a move', () => {
    const before = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
    const promoted = after(before, 'e8=Q');
    expect([...diffPositions(parsePlacement(before), parsePlacement(promoted))]).toEqual([['e8', 'e7']]);
    expect([...diffPositions(parsePlacement(promoted), parsePlacement(before))]).toEqual([['e7', 'e8']]);
  });

  it('redraws instead of animating big jumps', () => {
    const middlegame = after(START, 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'd6');
    expect(diffPositions(parsePlacement(middlegame), parsePlacement(START)).size).toBe(0);
  });

  it('keeps piece ids across moves', () => {
    const first = initialPieces(parsePlacement(START));
    const e2Pawn = first.find((piece) => piece.square === 'e2');
    const next = reconcilePieces(first, parsePlacement(after(START, 'e4')), 1);
    expect(next).toHaveLength(32);
    expect(next.find((piece) => piece.square === 'e4')?.id).toBe(e2Pawn?.id);
    // Untouched pieces are the same objects.
    expect(next.find((piece) => piece.square === 'g1')).toBe(first.find((piece) => piece.square === 'g1'));
    expect(new Set(next.map((piece) => piece.id)).size).toBe(32);
  });

  it('keeps ids unique when a captured piece comes back', () => {
    const before = after(START, 'e4', 'd5');
    const captured = after(before, 'exd5');
    const v1 = initialPieces(parsePlacement(before));
    const v2 = reconcilePieces(v1, parsePlacement(captured), 1);
    expect(v2).toHaveLength(31);
    const v3 = reconcilePieces(v2, parsePlacement(before), 2);
    expect(v3).toHaveLength(32);
    expect(new Set(v3.map((piece) => piece.id)).size).toBe(32);
    // The white pawn slid back and kept its id.
    expect(v3.find((piece) => piece.square === 'e4')?.id).toBe(v1.find((piece) => piece.square === 'e4')?.id);
  });

  it('lists legal targets and the checked king', () => {
    const info = getLegalInfo(START);
    expect(info.turn).toBe('w');
    expect(info.targets.get('g1')?.map((t) => t.to).sort()).toEqual(['f3', 'h3']);
    expect(info.check).toBeNull();

    const check = getLegalInfo(after(START, 'f3', 'e5', 'g4', 'Qh4'));
    expect(check.check).toBe('e1');

    const promo = getLegalInfo('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    const e7 = promo.targets.get('e7') ?? [];
    expect(e7).toHaveLength(1);
    expect(e7[0]).toMatchObject({ to: 'e8', promotion: true });

    expect(getLegalInfo('not a fen').targets.size).toBe(0);
  });

  it('places promotion choices toward the center of the board', () => {
    const top = promotionChoices('e8', 'w', 40);
    expect(top.map((choice) => choice.y)).toEqual([0, 40, 80, 120]);
    const flipped = promotionChoices('e8', 'b', 40);
    expect(flipped.map((choice) => choice.y)).toEqual([280, 240, 200, 160]);
    expect(promotionChoiceAt(170, 45, 'e8', 'w', 40)).toBe('n');
    expect(promotionChoiceAt(10, 10, 'e8', 'w', 40)).toBeNull();
  });
});
