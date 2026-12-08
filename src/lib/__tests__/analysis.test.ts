import { describe, expect, it } from '@jest/globals';
import { Chess } from 'chess.js';

import { computeAccuracy, getMovesAccuracy } from '@/lib/analysis/accuracy';
import { getMovesClassification, getMoveBasicClassification } from '@/lib/analysis/classification';
import { computeEstimatedElo } from '@/lib/analysis/estimateElo';
import { getResultProperty, parseEvaluationResults, sortLines } from '@/lib/analysis/uci';
import { getLineWinPercentage, getWinPercentageFromCp } from '@/lib/analysis/winPercentage';
import { getEvaluateGameParams } from '@/lib/chess';
import { MoveClassification, type PositionEval } from '@/types/chess';

const cpEval = (cp: number, pv: string[] = [], bestMove?: string, lines = 2): PositionEval => ({
  bestMove,
  lines: Array.from({ length: lines }, (_, i) => ({
    pv: i === 0 ? pv : [`a${i}a${i}`],
    cp: i === 0 ? cp : cp - 100 * i,
    depth: 16,
    multiPv: i + 1,
  })),
});

describe('win percentage', () => {
  it('is 50% for an equal position and symmetric', () => {
    expect(getWinPercentageFromCp(0)).toBeCloseTo(50);
    expect(getWinPercentageFromCp(300) + getWinPercentageFromCp(-300)).toBeCloseTo(100);
  });

  it('clamps centipawns to +-1000', () => {
    expect(getWinPercentageFromCp(5000)).toBeCloseTo(getWinPercentageFromCp(1000));
    expect(getWinPercentageFromCp(1000)).toBeCloseTo(97.53, 1);
  });

  it('maps mates to 100 / 0', () => {
    expect(getLineWinPercentage({ mate: 3 })).toBe(100);
    expect(getLineWinPercentage({ mate: -2 })).toBe(0);
  });

  it('throws without a score', () => {
    expect(() => getLineWinPercentage({})).toThrow();
  });
});

describe('accuracy', () => {
  it('gives ~100% to moves that keep the evaluation', () => {
    expect(getMovesAccuracy([50, 50, 50])).toEqual([100, 100]);
    const positions = Array.from({ length: 10 }, () => cpEval(20));
    const accuracy = computeAccuracy(positions);
    expect(accuracy.white).toBeCloseTo(100, 0);
    expect(accuracy.black).toBeCloseTo(100, 0);
  });

  it('punishes the side that blunders', () => {
    // positions[2] -> positions[3] is White's second move: +0.20 to -6.00
    const cps = [20, 20, 20, -600, -600, -600, -600, -600];
    const accuracy = computeAccuracy(cps.map((cp) => cpEval(cp)));
    expect(accuracy.white).toBeLessThan(accuracy.black);
    expect(accuracy.white).toBeLessThan(80);
  });
});

describe('estimated Elo', () => {
  it('needs at least two positions', () => {
    expect(computeEstimatedElo([cpEval(0)])).toBeUndefined();
  });

  it('gives a perfect game a high estimate', () => {
    const elo = computeEstimatedElo(Array.from({ length: 20 }, () => cpEval(30)));
    expect(elo?.white).toBeCloseTo(3100);
    expect(elo?.black).toBeCloseTo(3100);
  });

  it('pulls the estimate towards the rating', () => {
    const cps = [0, 0, -50, -50, -100, -100, -150, -150];
    const withoutRating = computeEstimatedElo(cps.map((cp) => cpEval(cp)));
    const withRating = computeEstimatedElo(
      cps.map((cp) => cpEval(cp)),
      1500,
      1500,
    );
    expect(withoutRating && withRating).toBeTruthy();
    expect(withRating!.white).not.toBeCloseTo(withoutRating!.white);
  });
});

describe('move classification', () => {
  it('uses Chesskit thresholds', () => {
    expect(getMoveBasicClassification(50, 25, true)).toBe(MoveClassification.Blunder);
    expect(getMoveBasicClassification(50, 35, true)).toBe(MoveClassification.Mistake);
    expect(getMoveBasicClassification(50, 42, true)).toBe(MoveClassification.Inaccuracy);
    expect(getMoveBasicClassification(50, 47, true)).toBe(MoveClassification.Okay);
    expect(getMoveBasicClassification(50, 49, true)).toBe(MoveClassification.Excellent);
    // Black's perspective is mirrored
    expect(getMoveBasicClassification(50, 75, false)).toBe(MoveClassification.Blunder);
  });

  it('labels book moves, best moves and blunders', () => {
    const game = new Chess();
    // 1. e4 e5 2. Ke2 are named positions; 2... Qh4 3. Ke1 are not.
    for (const move of ['e4', 'e5', 'Ke2', 'Qh4', 'Ke1']) game.move(move);
    const { fens, uciMoves } = getEvaluateGameParams(game);

    const positions: PositionEval[] = [
      cpEval(20, ['e2e4'], 'e2e4'),
      cpEval(30, ['e7e5'], 'e7e5'),
      cpEval(25, ['g1f3'], 'g1f3'),
      cpEval(-150, ['d8h4'], 'd8h4'),
      cpEval(-140, ['g1f3'], 'g1f3'),
      cpEval(-900, ['h4e4'], 'h4e4'),
    ];
    const classified = getMovesClassification(positions, uciMoves, fens);

    expect(classified[0].moveClassification).toBeUndefined();
    expect(classified[1].moveClassification).toBe(MoveClassification.Opening);
    expect(classified[2].moveClassification).toBe(MoveClassification.Opening);
    expect(classified[3].moveClassification).toBe(MoveClassification.Opening);
    // Qh4 was the engine's best move in the previous position
    expect(classified[4].moveClassification).toBe(MoveClassification.Best);
    // Ke1 drops White from -1.40 to -9.00
    expect(classified[5].moveClassification).toBe(MoveClassification.Blunder);
    expect(classified[5].opening).toBe(classified[3].opening);
  });

  it('labels the only legal move as forced', () => {
    // White king in check from an undefended queen: Kxb2 is the only move.
    const game = new Chess('k7/8/8/8/8/8/1q6/K7 w - - 0 1');
    expect(game.moves()).toEqual(['Kxb2']);
    game.move('Kxb2');
    const { fens, uciMoves } = getEvaluateGameParams(game);
    const positions: PositionEval[] = [
      { bestMove: 'a1b2', lines: [{ pv: ['a1b2'], cp: 0, depth: 20, multiPv: 1 }] },
      { bestMove: 'a8b7', lines: [{ pv: ['a8b7'], cp: 0, depth: 20, multiPv: 1 }] },
    ];
    const classified = getMovesClassification(positions, uciMoves, fens);
    expect(classified[1].moveClassification).toBe(MoveClassification.Forced);
  });
});

describe('UCI parsing', () => {
  const fenWhite = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const fenBlack = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

  it('reads properties', () => {
    expect(getResultProperty('info depth 12 multipv 2 score cp 30', 'depth')).toBe('12');
    expect(getResultProperty('info depth 12', 'multipv')).toBeUndefined();
  });

  it('keeps the deepest line per multipv and sorts best first', () => {
    const result = parseEvaluationResults(
      [
        'info depth 10 seldepth 12 multipv 1 score cp 25 nodes 100 pv e2e4 e7e5',
        'info depth 10 seldepth 12 multipv 2 score cp 40 nodes 100 pv d2d4 d7d5',
        'info depth 11 seldepth 12 multipv 1 score cp 31 nodes 100 pv e2e4 c7c5',
        'bestmove e2e4 ponder c7c5',
      ],
      fenWhite,
    );
    expect(result.bestMove).toBe('e2e4');
    expect(result.lines.map((l) => l.cp)).toEqual([40, 31]);
    expect(result.lines[1].depth).toBe(11);
  });

  it('converts scores to White point of view when Black is to move', () => {
    const result = parseEvaluationResults(
      [
        'info depth 15 multipv 1 score cp 20 pv c7c5',
        'info depth 15 multipv 2 score mate 3 pv d8h4',
        'bestmove d8h4',
      ],
      fenBlack,
    );
    expect(result.lines[0].mate).toBe(-3);
    expect(result.lines[1].cp).toBe(-20);
  });

  it('sorts mates before centipawns', () => {
    const lines = [
      { pv: [], cp: 500, depth: 1, multiPv: 1 },
      { pv: [], mate: 2, depth: 1, multiPv: 2 },
      { pv: [], mate: -1, depth: 1, multiPv: 3 },
    ].sort(sortLines);
    expect(lines.map((l) => l.mate ?? l.cp)).toEqual([2, 500, -1]);
  });
});
