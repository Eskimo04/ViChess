import { describe, expect, it } from '@jest/globals';
import { Chess } from 'chess.js';

import { positionKey } from '@/lib/chess';
import { findOpeningMistakes, walkRepertoire } from '@/lib/insights/walk';
import { judgeMove, verdictFor } from '@/lib/trainer/engineCheck';
import {
  buildRepIndex,
  findPathTo,
  getRepStats,
  ROOT_KEY,
  sanLineToUci,
  trainablePositions,
  type RepMove,
} from '@/lib/trainer/repertoire';
import { newCard, review } from '@/lib/trainer/srs';
import { MoveClassification, type GameEval, type PositionEval } from '@/types/chess';

/** Repertoire moves for a line of SAN moves from the start. */
const line = (repertoireId: string, sans: string[]): RepMove[] => {
  const chess = new Chess();
  return sans.map((san, i) => {
    const fen = positionKey(chess.fen());
    const move = chess.move(san);
    return { repertoireId, fen, uci: move.from + move.to + (move.promotion ?? ''), san: move.san, createdAt: i };
  });
};

/** Like the database, which keeps one row per (position, move). */
const unique = (moves: RepMove[]) => [
  ...new Map(moves.map((move) => [`${move.fen}|${move.uci}`, move])).values(),
];

const whiteRep = buildRepIndex(
  unique([...line('r1', ['e4', 'e5', 'Nf3']), ...line('r1', ['e4', 'c5', 'Nf3'])]),
);

describe('repertoire index', () => {
  it('merges transpositions and finds trainable positions', () => {
    // Position after 1.e4 holds both prepared replies.
    const afterE4 = whiteRep.get(positionKey(new Chess().move('e4').after));
    expect(afterE4?.map((m) => m.san).sort()).toEqual(['c5', 'e5']);
    const trainable = trainablePositions(whiteRep, 'w');
    // Start, after 1.e4 e5 and after 1.e4 c5.
    expect(trainable).toHaveLength(3);
    expect(trainable).toContain(ROOT_KEY);
    const stats = getRepStats(whiteRep, 'w');
    expect(stats.moves).toBe(5);
    expect(stats.leaves).toBe(2);
    expect(stats.maxDepth).toBe(3);
  });

  it('finds the path to a position', () => {
    const chess = new Chess();
    chess.move('e4');
    chess.move('c5');
    expect(findPathTo(whiteRep, positionKey(chess.fen()))).toEqual(['e2e4', 'c7c5']);
    expect(findPathTo(whiteRep, 'nowhere')).toBeNull();
  });

  it('parses SAN sequences with numbers and comments', () => {
    expect(sanLineToUci('1. e4 e5 2. Nf3 {main} Nc6 (2... d6) 3. Bb5 *')).toEqual([
      'e2e4',
      'e7e5',
      'g1f3',
      'b8c6',
      'f1b5',
    ]);
  });
});

const uciLine = (sans: string[]) => {
  const chess = new Chess();
  return sans.map((san) => {
    const move = chess.move(san);
    return move.from + move.to + (move.promotion ?? '');
  });
};

describe('walkRepertoire', () => {
  it('follows the repertoire to its end', () => {
    expect(walkRepertoire(whiteRep, 'w', uciLine(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']))).toEqual({
      kind: 'followed',
      plies: 3,
    });
    // A game shorter than the preparation also counts as followed.
    expect(walkRepertoire(whiteRep, 'w', uciLine(['e4']))).toEqual({ kind: 'followed', plies: 1 });
  });

  it('reports where the player left the repertoire', () => {
    const walk = walkRepertoire(whiteRep, 'w', uciLine(['e4', 'e5', 'Bc4']));
    expect(walk.kind).toBe('deviation');
    if (walk.kind !== 'deviation') return;
    expect(walk.ply).toBe(2);
    expect(walk.played).toEqual({ uci: 'f1c4', san: 'Bc4' });
    expect(walk.expected).toEqual([{ uci: 'g1f3', san: 'Nf3' }]);

    const first = walkRepertoire(whiteRep, 'w', uciLine(['d4']));
    expect(first).toMatchObject({ kind: 'deviation', ply: 0, played: { san: 'd4' } });
  });

  it('reports opponent moves the repertoire does not answer', () => {
    expect(walkRepertoire(whiteRep, 'w', uciLine(['e4', 'e6', 'd4']))).toMatchObject({
      kind: 'gap',
      ply: 1,
      move: { uci: 'e7e6', san: 'e6' },
    });
  });

  it('works for black repertoires', () => {
    const blackRep = buildRepIndex(line('r2', ['e4', 'c5']));
    expect(walkRepertoire(blackRep, 'b', uciLine(['d4', 'd5']))).toMatchObject({ kind: 'gap', ply: 0 });
    expect(walkRepertoire(blackRep, 'b', uciLine(['e4', 'e5']))).toMatchObject({
      kind: 'deviation',
      ply: 1,
      expected: [{ san: 'c5' }],
    });
    expect(walkRepertoire(blackRep, 'b', uciLine(['e4', 'c5', 'Nf3']))).toEqual({
      kind: 'followed',
      plies: 2,
    });
  });
});

const evalOf = (cp: number, bestMove?: string, classification?: PositionEval['moveClassification']) => ({
  bestMove,
  moveClassification: classification,
  lines: [{ pv: bestMove ? [bestMove] : ['a2a3'], cp, depth: 18, multiPv: 1 }],
});

describe('findOpeningMistakes', () => {
  const moves = uciLine(['e4', 'e5', 'Qh5', 'Nc6']);
  const gameEval: GameEval = {
    positions: [
      evalOf(30, 'e2e4'),
      evalOf(30, 'e7e5', MoveClassification.Opening),
      evalOf(30, 'g1f3', MoveClassification.Opening),
      evalOf(-120, 'b8c6', MoveClassification.Mistake),
      evalOf(-110, 'g1f3', MoveClassification.Best),
    ],
    accuracy: { white: 80, black: 90 },
    settings: { engine: 'test', depth: 18, multiPv: 1, date: '' },
  };

  it('finds the player mistakes with the better move', () => {
    const hits = findOpeningMistakes(gameEval, moves, 'w', 24);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      ply: 2,
      played: { uci: 'd1h5', san: 'Qh5' },
      best: { uci: 'g1f3', san: 'Nf3' },
      classification: MoveClassification.Mistake,
    });
    expect(hits[0].loss).toBeGreaterThan(10);
    const chess = new Chess();
    chess.move('e4');
    chess.move('e5');
    expect(hits[0].fen).toBe(positionKey(chess.fen()));
  });

  it('ignores the other side and plies past the limit', () => {
    expect(findOpeningMistakes(gameEval, moves, 'b', 24)).toHaveLength(0);
    expect(findOpeningMistakes(gameEval, moves, 'w', 2)).toHaveLength(0);
  });
});

describe('engine checks', () => {
  const START = new Chess().fen();
  const before: PositionEval = {
    bestMove: 'e2e4',
    lines: [
      { pv: ['e2e4', 'e7e5'], cp: 35, depth: 20, multiPv: 1 },
      { pv: ['d2d4', 'd7d5'], cp: 30, depth: 20, multiPv: 2 },
      { pv: ['g1f3', 'g8f6'], cp: 25, depth: 20, multiPv: 3 },
    ],
  };

  it('accepts the engine move and close alternatives', () => {
    expect(judgeMove(START, 'e2e4', before, null, 8)).toMatchObject({ verdict: 'good', loss: 0 });
    const d4 = judgeMove(START, 'd2d4', before, null, 8)!;
    expect(d4.verdict).toBe('good');
    expect(d4.best).toEqual({ uci: 'e2e4', san: 'e4', evalLabel: '+0.35' });
    expect(d4.loss).toBeCloseTo(0.46, 1);
  });

  it('uses the position after the move when it is not among the lines', () => {
    const after: PositionEval = { lines: [{ pv: ['e7e5'], cp: -50, depth: 19, multiPv: 1 }] };
    const f3 = judgeMove(START, 'f2f3', before, after, 5)!;
    expect(f3.loss).toBeCloseTo(7.8, 1);
    expect(f3.verdict).toBe('dubious');
    expect(f3.evalLabel).toBe('-0.50');
    expect(judgeMove(START, 'f2f3', before, null, 5)).toBeNull();
  });

  it('measures losses from Black point of view', () => {
    const chess = new Chess();
    chess.move('e4');
    const blackToMove: PositionEval = {
      lines: [
        { pv: ['c7c5'], cp: 30, depth: 20, multiPv: 1 },
        { pv: ['e7e5'], cp: 35, depth: 20, multiPv: 2 },
        { pv: ['g7g5'], cp: 250, depth: 20, multiPv: 3 },
      ],
    };
    const e5 = judgeMove(chess.fen(), 'e7e5', blackToMove, null, 8)!;
    expect(e5.verdict).toBe('good');
    expect(e5.loss).toBeGreaterThan(0);
    const g5 = judgeMove(chess.fen(), 'g7g5', blackToMove, null, 8)!;
    expect(g5.verdict).toBe('bad');
    expect(g5.best?.san).toBe('c5');
    expect(verdictFor(9, 8)).toBe('dubious');
    expect(verdictFor(16, 8)).toBe('bad');
  });
});

describe('spaced repetition', () => {
  it('grows intervals on success and resets on failure', () => {
    const t0 = Date.UTC(2025, 0, 1);
    let card = newCard(t0);
    card = review(card, 'good', t0);
    expect(card.reps).toBe(1);
    expect(card.intervalDays).toBe(1);
    card = review(card, 'good', card.dueAt);
    expect(card.intervalDays).toBe(3);
    card = review(card, 'good', card.dueAt);
    expect(card.intervalDays).toBeCloseTo(3 * card.ease, 0);
    const failed = review(card, 'again', card.dueAt);
    expect(failed.reps).toBe(0);
    expect(failed.lapses).toBe(1);
    expect(failed.dueAt - card.dueAt).toBe(10 * 60 * 1000);
    expect(failed.ease).toBeLessThan(card.ease);
  });
});
