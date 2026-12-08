import { describe, expect, it } from '@jest/globals';

import { pickWeakMove } from '@/lib/engine/analysis';
import {
  formatClock,
  formatUciPv,
  getCapturedPieces,
  getClockAt,
  getIsPieceSacrifice,
  getLineEvalLabel,
  getMaterialDifference,
  isFen,
  isSimplePieceRecapture,
  parseClock,
  parsePgn,
  positionKey,
  uciLineToSan,
} from '@/lib/chess';
import { speedFromTimeControl } from '@/lib/db/games';
import { formatTimeControl } from '@/lib/format';
import { getLastOpeningName, getOpeningFamily, getOpeningName } from '@/lib/openings';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('chess helpers', () => {
  it('parses clocks like Chesskit', () => {
    expect(parseClock('[%clk 0:03:21.4]')).toEqual({ hours: 0, minutes: 3, seconds: 21, tenths: 4 });
    expect(parseClock('no clock')).toBeUndefined();
    expect(formatClock({ hours: 0, minutes: 0, seconds: 12, tenths: 3 })).toBe('00:12.3');
    expect(formatClock({ hours: 1, minutes: 2, seconds: 3, tenths: 0 })).toBe('1:02:03');
  });

  it('converts Lichess castling notation', () => {
    expect(formatUciPv('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['e1h1', 'e8a8'])).toEqual([
      'e1g1',
      'e8c8',
    ]);
    // No castling rights: leave the moves alone
    expect(formatUciPv('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1', ['e1h1'])).toEqual(['e1h1']);
  });

  it('formats evaluation labels', () => {
    expect(getLineEvalLabel({ cp: 34 })).toBe('+0.34');
    expect(getLineEvalLabel({ cp: -120 })).toBe('-1.20');
    expect(getLineEvalLabel({ mate: -3 })).toBe('-M3');
  });

  it('counts material and captured pieces', () => {
    expect(getMaterialDifference(START)).toBe(0);
    expect(getMaterialDifference('4k3/8/8/8/8/8/8/3QK3 w - - 0 1')).toBe(9);
    const captured = getCapturedPieces('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'w');
    expect(captured.find((c) => c.piece === 'bP')?.count).toBe(8);
    expect(captured.find((c) => c.piece === 'bQ')?.count).toBe(1);
  });

  it('detects a piece sacrifice', () => {
    // Bxf7+ Kxf7 gives a bishop for a pawn.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3';
    expect(getIsPieceSacrifice(fen, 'c4f7', ['e8f7'])).toBe(true);
    // A quiet developing move is not a sacrifice.
    expect(getIsPieceSacrifice(fen, 'b1c3', ['g8f6'])).toBe(false);
  });

  it('detects a simple recapture', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(isSimplePieceRecapture(fen, ['e4d5', 'd8d5'])).toBe(true);
    expect(isSimplePieceRecapture(fen, ['e4e5', 'f7f6'])).toBe(false);
  });

  it('validates FENs', () => {
    expect(isFen(START)).toBe(true);
    expect(isFen('not a fen')).toBe(false);
    expect(isFen('[Event "x"]')).toBe(false);
  });

  it('converts UCI lines to SAN', () => {
    expect(uciLineToSan(START, ['e2e4', 'e7e5', 'g1f3', 'zzzz', 'b8c6'])).toEqual([
      'e4',
      'e5',
      'Nf3',
    ]);
  });

  it('ignores move counters in position keys', () => {
    expect(positionKey(START)).toBe(positionKey(START.replace(' 0 1', ' 4 9')));
  });
});

describe('PGN parsing', () => {
  const pgn = `[Event "Live Chess"]
[Site "Chess.com"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[TimeControl "180+2"]

1. e4 {[%clk 0:03:01.5]} 1... e5 {[%clk 0:03:00.9]} 2. Qh5 {[%clk 0:02:58]} 2... Nc6 {[%clk 0:02:59]} 3. Bc4 {[%clk 0:02:50]} 3... Nf6 {[%clk 0:02:55]} 4. Qxf7# 1-0`;

  it('extracts moves, positions and clocks', () => {
    const parsed = parsePgn(pgn);
    expect(parsed.moves).toHaveLength(7);
    expect(parsed.fens).toHaveLength(8);
    expect(parsed.moves[0].uci).toBe('e2e4');
    expect(parsed.moves[6].san).toBe('Qxf7#');
    expect(parsed.moves[6].isCheck).toBe(true);
    expect(parsed.headers.White).toBe('alice');
    // After 3 moves, White's clock is from move 2 (Qh5), Black's from 1...e5
    expect(getClockAt(parsed, 3, 'w')?.seconds).toBe(58);
    expect(getClockAt(parsed, 3, 'b')?.seconds).toBe(0);
    expect(getClockAt(parsed, 0, 'w')).toBeUndefined();
  });

  it('handles Windows line endings', () => {
    expect(parsePgn(pgn.replace(/\n/g, '\r\n')).moves).toHaveLength(7);
  });
});

describe('openings', () => {
  it('finds names by placement', () => {
    expect(getOpeningName(START)).toBeUndefined();
    expect(getOpeningName('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe(
      "King's Pawn Game",
    );
    expect(
      getLastOpeningName([
        START,
        'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        '8/8/8/8/8/8/8/K6k w - - 0 1',
      ]),
    ).toBe("King's Pawn Game");
    expect(getOpeningFamily('Sicilian Defense: Najdorf Variation')).toBe('Sicilian Defense');
  });
});

describe('time controls', () => {
  it('classifies speeds', () => {
    expect(speedFromTimeControl('60')).toBe('bullet');
    expect(speedFromTimeControl('180+2')).toBe('blitz');
    expect(speedFromTimeControl('600')).toBe('rapid');
    expect(speedFromTimeControl('1800+20')).toBe('classical');
    expect(speedFromTimeControl('1/259200')).toBe('daily');
    expect(speedFromTimeControl('0+1')).toBe('bullet');
    expect(speedFromTimeControl('40/7200:3600')).toBe('classical');
    expect(speedFromTimeControl('-')).toBe('unknown');
    expect(speedFromTimeControl('?')).toBe('unknown');
    expect(speedFromTimeControl(undefined)).toBe('unknown');
  });

  it('formats PGN time controls for display', () => {
    expect(formatTimeControl('180+2')).toBe('3+2');
    expect(formatTimeControl('180+0')).toBe('3 min');
    expect(formatTimeControl('600')).toBe('10 min');
    expect(formatTimeControl('90+0')).toBe('1.5 min');
    expect(formatTimeControl('15+0')).toBe('15 sec');
    expect(formatTimeControl('30+1')).toBe('30s+1');
    expect(formatTimeControl('0+1')).toBe('0+1');
    expect(formatTimeControl('5400+30')).toBe('90+30');
    expect(formatTimeControl('1/86400')).toBe('1 day');
    expect(formatTimeControl('1/259200')).toBe('3 days');
    expect(formatTimeControl('40/7200:3600')).toBe('120 min');
    expect(formatTimeControl('-')).toBeUndefined();
    expect(formatTimeControl('?')).toBeUndefined();
    expect(formatTimeControl(undefined)).toBeUndefined();
  });
});

describe('weak bot moves', () => {
  const positionEval = {
    lines: [
      { pv: ['e2e4'], cp: 50, depth: 6, multiPv: 1 },
      { pv: ['a2a3'], cp: -20, depth: 6, multiPv: 2 },
      { pv: ['g2g4'], cp: -300, depth: 6, multiPv: 3 },
    ],
  };

  it('always plays the best move when the roll is low', () => {
    expect(pickWeakMove(positionEval, 400, () => 0)).toBe('e2e4');
  });

  it('sometimes plays worse moves at low ratings but rarely at high ones', () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const count = (elo: number) => {
      let notBest = 0;
      for (let i = 0; i < 500; i++) if (pickWeakMove(positionEval, elo, random) !== 'e2e4') notBest++;
      return notBest;
    };
    expect(count(400)).toBeGreaterThan(count(1300));
    expect(count(1300)).toBeLessThan(150);
  });
});
