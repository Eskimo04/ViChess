import { describe, expect, it } from '@jest/globals';

import { countClassifications, winPercentages } from '@/lib/analysis/summary';
import { movesToPgn, parsePgn } from '@/lib/chess';
import { detectInput } from '@/lib/importInput';
import { MoveClassification, type PositionEval } from '@/types/chess';

describe('detectInput', () => {
  it('recognizes each kind of pasted text', () => {
    expect(detectInput('   ')).toEqual({ kind: 'empty' });
    expect(detectInput('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toEqual({
      kind: 'fen',
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    });
    expect(detectInput('https://lichess.org/abcdEFGH/black')).toEqual({ kind: 'lichess', id: 'abcdEFGH' });
    expect(detectInput('https://www.chess.com/game/live/123456789')).toEqual({ kind: 'chesscom-link' });
    expect(detectInput('https://example.com/game')).toEqual({ kind: 'unknown' });
    expect(detectInput('hello there')).toEqual({ kind: 'unknown' });
  });

  it('counts readable and unreadable games of a PGN', () => {
    const one = '[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 *';
    const broken = '[White "C"]\n[Black "D"]\n\n1. e4 e4 *';
    const detected = detectInput(`${one}\n\n${broken}\n\n${one}`);
    expect(detected.kind).toBe('pgn');
    if (detected.kind === 'pgn') {
      expect(detected.games).toHaveLength(2);
      expect(detected.invalid).toBe(1);
    }
    expect(detectInput('1. d4 d5 2. c4')).toMatchObject({ kind: 'pgn', invalid: 0 });
  });
});

describe('review summary helpers', () => {
  it('counts classifications per side', () => {
    const position = (moveClassification?: MoveClassification): PositionEval => ({
      lines: [{ pv: [], depth: 10, multiPv: 1, cp: 0 }],
      moveClassification,
    });
    const counts = countClassifications(
      [position(), position(MoveClassification.Best), position(MoveClassification.Blunder), position(MoveClassification.Best)],
      ['w', 'b', 'w'],
    );
    expect(counts.w[MoveClassification.Best]).toBe(2);
    expect(counts.b[MoveClassification.Blunder]).toBe(1);
    expect(counts.b[MoveClassification.Best]).toBe(0);
  });

  it('maps evaluations to winning chances', () => {
    const values = winPercentages([
      { lines: [{ pv: [], depth: 1, multiPv: 1, cp: 0 }] },
      { lines: [{ pv: [], depth: 1, multiPv: 1, mate: 2 }] },
      { lines: [{ pv: [], depth: 1, multiPv: 1, mate: -1 }] },
      { lines: [] },
    ]);
    expect(values[0]).toBeCloseTo(50);
    expect(values[1]).toBe(100);
    expect(values[2]).toBe(0);
    expect(values[3]).toBe(50);
  });
});

describe('movesToPgn', () => {
  it('writes moves and a custom start position', () => {
    const start = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    const pgn = movesToPgn(start, [{ san: 'e4' }, { san: 'Kd7' }], { White: 'Me', Black: 'You' });
    const parsed = parsePgn(pgn);
    expect(parsed.startFen).toBe(start);
    expect(parsed.moves.map((m) => m.san)).toEqual(['e4', 'Kd7']);
    expect(parsed.headers.White).toBe('Me');
  });
});
