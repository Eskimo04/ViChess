import { describe, expect, it } from '@jest/globals';

import type { ChessComGame } from '@/lib/api/chesscom';
import type { LichessGame } from '@/lib/api/lichess';
import { DEFAULT_POSITION, positionKey } from '@/lib/chess';
import { resultShares } from '@/lib/explorer/explorer';
import {
  importChessComGame,
  importLichessGame,
  importPgnGame,
  splitPgnGames,
  summarizePgn,
} from '@/lib/sync/importers';
import { isValidUsername, parseUsernameInput } from '@/lib/sync/sync';

const RUY_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.05.01"]
[White "Alice"]
[Black "bob"]
[Result "1-0"]
[ECO "C60"]
[TimeControl "180+2"]
[Termination "Alice won by resignation"]

1. e4 {[%clk 0:03:01.9]} 1... e5 {[%clk 0:03:00]} 2. Nf3 {[%clk 0:03:02]} 2... Nc6 {[%clk 0:03:01]} 3. Bb5 {[%clk 0:03:03]} 3... a6 {[%clk 0:03:02]} 1-0`;

const chessComGame = (overrides: Partial<ChessComGame> = {}): ChessComGame => ({
  uuid: 'abc-123',
  url: 'https://www.chess.com/game/live/123',
  pgn: RUY_PGN,
  white: { username: 'Alice', rating: 1500, result: 'win' },
  black: { username: 'bob', rating: 1480, result: 'resigned' },
  time_control: '180+2',
  time_class: 'blitz',
  end_time: 1_700_000_000,
  rated: true,
  rules: 'chess',
  ...overrides,
});

const lichessGame = (overrides: Partial<LichessGame> = {}): LichessGame => ({
  id: 'q7ZvsdUF',
  rated: true,
  variant: 'standard',
  speed: 'rapid',
  perf: 'rapid',
  createdAt: 1_700_000_000_000,
  lastMoveAt: 1_700_000_600_000,
  status: 'mate',
  players: {
    white: { user: { name: 'Carol', id: 'carol' }, rating: 1720 },
    black: { user: { name: 'DaveTheGreat', id: 'davethegreat' }, rating: 1690 },
  },
  winner: 'white',
  opening: { eco: 'C20', name: "King's Pawn Game", ply: 2 },
  pgn: `[Event "Rated rapid game"]\n[Site "https://lichess.org/q7ZvsdUF"]\n[UTCDate "2023.11.14"]\n[White "Carol"]\n[Black "DaveTheGreat"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`,
  clock: { initial: 600, increment: 5, totalTime: 800 },
  ...overrides,
});

describe('summarizePgn', () => {
  it('reads moves, opening and explorer moves in one pass', () => {
    const summary = summarizePgn(RUY_PGN)!;
    expect(summary.movesCount).toBe(6);
    expect(summary.isStandardStart).toBe(true);
    expect(summary.opening).toMatch(/Ruy Lopez/);
    expect(summary.moves).toHaveLength(6);
    expect(summary.moves[0]).toEqual({ fen: positionKey(DEFAULT_POSITION), uci: 'e2e4', san: 'e4' });
    expect(summary.headers.White).toBe('Alice');
  });

  it('rejects broken PGN and skips explorer moves for custom starts', () => {
    expect(summarizePgn('1. e4 e5 2. Ke3 Ke6 3. Qxh8')).toBeNull();
    const custom = summarizePgn(
      '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/4K2R w K - 0 1"]\n\n1. O-O Kd7 *',
    )!;
    expect(custom.isStandardStart).toBe(false);
    expect(custom.moves).toHaveLength(0);
    expect(custom.movesCount).toBe(2);
  });
});

describe('importChessComGame', () => {
  it('builds a record from the account owner point of view', () => {
    const imported = importChessComGame(chessComGame(), {
      accountId: 'chesscom:bob',
      username: 'Bob',
    })!;
    const { record } = imported;
    expect(record.id).toBe('chesscom:bob:abc-123');
    expect(record.userColor).toBe('b');
    expect(record.userResult).toBe('loss');
    expect(record.result).toBe('1-0');
    expect(record.speed).toBe('blitz');
    expect(record.timeControl).toBe('180+2');
    expect(record.playedAt).toBe(1_700_000_000_000);
    expect(record.white).toBe('Alice');
    expect(record.opening).toMatch(/Ruy Lopez/);
    expect(record.openingLine).toBe('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6');
    expect(imported.increments).toHaveLength(6);
    expect(imported.increments.every((inc) => inc.color === 'b' && inc.result === '1-0')).toBe(true);
    expect(imported.increments[0].accountId).toBe('chesscom:bob');
  });

  it('skips variants and games without moves', () => {
    expect(importChessComGame(chessComGame({ rules: 'chess960' }), { accountId: null })).toBeNull();
    expect(importChessComGame(chessComGame({ pgn: undefined }), { accountId: null })).toBeNull();
  });

  it('has no user side or explorer moves without an account', () => {
    const imported = importChessComGame(chessComGame(), { accountId: null })!;
    expect(imported.record.id).toBe('chesscom:abc-123');
    expect(imported.record.userColor).toBeUndefined();
    expect(imported.increments).toHaveLength(0);
  });
});

describe('importLichessGame', () => {
  it('maps players, speed and result', () => {
    const imported = importLichessGame(lichessGame(), {
      accountId: 'lichess:davethegreat',
      username: 'DaveTheGreat',
    })!;
    expect(imported.record.id).toBe('lichess:davethegreat:q7ZvsdUF');
    expect(imported.record.userColor).toBe('b');
    expect(imported.record.userResult).toBe('loss');
    expect(imported.record.timeControl).toBe('600+5');
    expect(imported.record.speed).toBe('rapid');
    expect(imported.record.url).toBe('https://lichess.org/q7ZvsdUF');
    expect(imported.record.movesCount).toBe(7);
    expect(imported.increments).toHaveLength(7);
  });

  it('stores clocks like a PGN TimeControl header', () => {
    const owner = { accountId: 'lichess:carol', username: 'carol' };
    const ultra = importLichessGame(
      lichessGame({ speed: 'ultraBullet', clock: { initial: 15, increment: 0, totalTime: 15 } }),
      owner,
    )!;
    expect(ultra.record.timeControl).toBe('15+0');
    expect(ultra.record.speed).toBe('bullet');
    const daily = importLichessGame(
      lichessGame({ speed: 'correspondence', clock: undefined, daysPerTurn: 3 }),
      owner,
    )!;
    expect(daily.record.timeControl).toBe('1/259200');
    expect(daily.record.speed).toBe('daily');
    const unlimited = importLichessGame(lichessGame({ clock: undefined }), owner)!;
    expect(unlimited.record.timeControl).toBe('-');
  });

  it('skips aborted games and variants', () => {
    const owner = { accountId: 'lichess:carol', username: 'carol' };
    expect(importLichessGame(lichessGame({ status: 'aborted', winner: undefined }), owner)).toBeNull();
    expect(importLichessGame(lichessGame({ variant: 'chess960' }), owner)).toBeNull();
  });

  it('labels games against the computer', () => {
    const imported = importLichessGame(
      lichessGame({ players: { white: { user: { name: 'Carol', id: 'carol' } }, black: { aiLevel: 3 } } }),
      { accountId: 'lichess:carol', username: 'Carol' },
    )!;
    expect(imported.record.black).toBe('Stockfish level 3');
    expect(imported.record.userColor).toBe('w');
    expect(imported.record.userResult).toBe('win');
  });
});

describe('PGN files', () => {
  it('splits multi-game files', () => {
    const games = splitPgnGames(`${RUY_PGN}\n\n[Event "Second"]\n[Result "*"]\n\n1. d4 d5 *\n`);
    expect(games).toHaveLength(2);
    expect(games[1]).toContain('[Event "Second"]');
    expect(splitPgnGames('1. e4 e5 *')).toEqual(['1. e4 e5 *']);
  });

  it('imports pasted games with a local id', () => {
    const imported = importPgnGame('[White "Me"]\n[Black "?"]\n[Date "2024.??.??"]\n\n1. d4 d5 2. c4 *', {
      userColor: 'w',
    })!;
    expect(imported.record.id).toMatch(/^local:/);
    expect(imported.record.white).toBe('Me');
    expect(imported.record.black).toBe('Black');
    expect(imported.record.result).toBe('*');
    expect(imported.record.userResult).toBeUndefined();
    expect(imported.record.playedAt).toBe(new Date(2024, 0, 1, 12).getTime());
    expect(imported.record.opening).toMatch(/Queen's Gambit/);
  });
});

describe('usernames', () => {
  it('accepts names, @names and profile links', () => {
    expect(parseUsernameInput('  Hikaru ')).toBe('Hikaru');
    expect(parseUsernameInput('@DrNykterstein')).toBe('DrNykterstein');
    expect(parseUsernameInput('https://www.chess.com/member/MagnusCarlsen')).toBe('MagnusCarlsen');
    expect(parseUsernameInput('https://lichess.org/@/Some_User-1/all')).toBe('Some_User-1');
    expect(isValidUsername('ab')).toBe(true);
    expect(isValidUsername('a')).toBe(false);
    expect(isValidUsername('bad name')).toBe(false);
  });
});

describe('explorer helpers', () => {
  it('rounds result shares to 100%', () => {
    expect(resultShares({ white: 1, draws: 1, black: 1 })).toEqual({ white: 33, draws: 34, black: 33 });
    expect(resultShares({ white: 0, draws: 0, black: 0 })).toEqual({ white: 0, draws: 0, black: 0 });
  });
});
