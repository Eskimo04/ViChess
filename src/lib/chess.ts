import { Chess, DEFAULT_POSITION, type Move, type PieceSymbol, type Square } from 'chess.js';

import { getPositionWinPercentage } from '@/lib/analysis/winPercentage';
import type { Clock, LineEval, Player, PositionEval } from '@/types/chess';

export { DEFAULT_POSITION };

export const STARTING_PLACEMENT = DEFAULT_POSITION.split(' ')[0];

export interface EvaluateGameParams {
  fens: string[];
  uciMoves: string[];
}

export const moveToUci = (move: Pick<Move, 'from' | 'to' | 'promotion'>): string =>
  move.from + move.to + (move.promotion || '');

export const getEvaluateGameParams = (game: Chess): EvaluateGameParams => {
  const history = game.history({ verbose: true });

  if (!history.length) return { fens: [game.fen()], uciMoves: [] };

  const fens = history.map((move) => move.before);
  fens.push(history[history.length - 1].after);

  const uciMoves = history.map(moveToUci);

  return { fens, uciMoves };
};

/** Parses a PGN. Throws a readable error when the PGN is invalid. */
export const getGameFromPgn = (pgn: string): Chess => {
  const game = new Chess();
  game.loadPgn(normalizePgn(pgn));
  return game;
};

/** Chess.com and Lichess exports sometimes use \r\n and trailing spaces. */
export const normalizePgn = (pgn: string): string => pgn.replace(/\r\n?/g, '\n').trim();

export const isFen = (input: string): boolean => {
  const fields = input.trim().split(/\s+/);
  if (fields.length < 2 || fields[0].split('/').length !== 8) return false;
  try {
    new Chess(input.trim());
    return true;
  } catch {
    return false;
  }
};

export const formatDateHeader = (date = new Date()): string =>
  date.toISOString().split('T')[0].replace(/-/g, '.');

export const setGameHeaders = (
  game: Chess,
  params: { white?: Player; black?: Player; resigned?: 'w' | 'b'; event?: string } = {},
): Chess => {
  game.setHeader('Event', params.event ?? 'ViChess Game');
  game.setHeader('Site', 'ViChess');
  game.setHeader('Date', formatDateHeader());

  const { white, black, resigned } = params;

  const whiteHeader = game.getHeaders().White;
  const blackHeader = game.getHeaders().Black;
  const whiteName = white?.name || (whiteHeader && whiteHeader !== '?' ? whiteHeader : 'White');
  const blackName = black?.name || (blackHeader && blackHeader !== '?' ? blackHeader : 'Black');

  game.setHeader('White', whiteName);
  game.setHeader('Black', blackName);

  if (white?.rating) game.setHeader('WhiteElo', `${white.rating}`);
  if (black?.rating) game.setHeader('BlackElo', `${black.rating}`);

  if (resigned) {
    game.setHeader('Result', resigned === 'w' ? '0-1' : '1-0');
    game.setHeader('Termination', `${resigned === 'w' ? blackName : whiteName} won by resignation`);
  }

  if (!game.isGameOver()) return game;

  if (game.isCheckmate()) {
    game.setHeader('Result', game.turn() === 'w' ? '0-1' : '1-0');
    game.setHeader('Termination', `${game.turn() === 'w' ? blackName : whiteName} won by checkmate`);
  }

  if (game.isInsufficientMaterial()) {
    game.setHeader('Result', '1/2-1/2');
    game.setHeader('Termination', 'Draw by insufficient material');
  }

  if (game.isStalemate()) {
    game.setHeader('Result', '1/2-1/2');
    game.setHeader('Termination', 'Draw by stalemate');
  }

  if (game.isThreefoldRepetition()) {
    game.setHeader('Result', '1/2-1/2');
    game.setHeader('Termination', 'Draw by threefold repetition');
  }

  if (game.isDrawByFiftyMoves()) {
    game.setHeader('Result', '1/2-1/2');
    game.setHeader('Termination', 'Draw by fifty-move rule');
  }

  return game;
};

/**
 * PGN of moves played from `startFen` (SetUp/FEN headers are added for other
 * start positions). Extra headers are copied as they are.
 */
export const movesToPgn = (
  startFen: string,
  moves: { san: string }[],
  headers: Record<string, string | undefined> = {},
): string => {
  const game = new Chess(startFen);
  for (const move of moves) game.move(move.san);
  for (const [key, value] of Object.entries(headers)) {
    if (value) game.setHeader(key, value);
  }
  if (startFen !== DEFAULT_POSITION) {
    game.setHeader('SetUp', '1');
    game.setHeader('FEN', startFen);
  }
  return game.pgn();
};

export const uciMoveParams = (
  uciMove: string,
): { from: Square; to: Square; promotion?: string | undefined } => ({
  from: uciMove.slice(0, 2) as Square,
  to: uciMove.slice(2, 4) as Square,
  promotion: uciMove.slice(4, 5) || undefined,
});

export const moveLineUciToSan = (fen: string): ((moveUci: string) => string) => {
  const game = new Chess(fen);

  return (moveUci: string): string => {
    try {
      const move = game.move(uciMoveParams(moveUci));
      return move.san;
    } catch {
      return moveUci;
    }
  };
};

/** Converts a UCI line to SAN, stopping at the first illegal move. */
export const uciLineToSan = (fen: string, uciMoves: string[]): string[] => {
  const game = new Chess(fen);
  const san: string[] = [];
  for (const uci of uciMoves) {
    try {
      san.push(game.move(uciMoveParams(uci)).san);
    } catch {
      break;
    }
  }
  return san;
};

export const getEvaluationBarValue = (
  position: PositionEval,
): { whiteBarPercentage: number; label: string } => {
  const whiteBarPercentage = getPositionWinPercentage(position);
  const bestLine = position.lines[0];

  if (bestLine.mate) {
    return { label: `M${Math.abs(bestLine.mate)}`, whiteBarPercentage };
  }

  const cp = bestLine.cp;
  if (!cp) return { whiteBarPercentage, label: '0.0' };

  const pEval = Math.abs(cp) / 100;
  let label = pEval.toFixed(1);

  if (label.toString().length > 3) {
    label = pEval.toFixed(0);
  }

  return { whiteBarPercentage, label };
};

export const getIsStalemate = (fen: string): boolean => {
  const game = new Chess(fen);
  return game.isStalemate();
};

export const getWhoIsCheckmated = (fen: string): 'w' | 'b' | null => {
  const game = new Chess(fen);
  if (!game.isCheckmate()) return null;
  return game.turn();
};

export const isSimplePieceRecapture = (fen: string, uciMoves: [string, string]): boolean => {
  const game = new Chess(fen);
  const moves = uciMoves.map((uciMove) => uciMoveParams(uciMove));

  if (moves[0].to !== moves[1].to) return false;

  const piece = game.get(moves[0].to);
  if (piece) return true;

  return false;
};

export const getIsPieceSacrifice = (
  fen: string,
  playedMove: string,
  bestLinePvToPlay: string[],
): boolean => {
  if (!bestLinePvToPlay.length) return false;

  const game = new Chess(fen);
  const whiteToPlay = game.turn() === 'w';
  const startingMaterialDifference = getMaterialDifference(fen);

  let moves = [playedMove, ...bestLinePvToPlay];
  if (moves.length % 2 === 1) {
    moves = moves.slice(0, -1);
  }
  let nonCapturingMovesTemp = 1;

  const capturedPieces: { w: PieceSymbol[]; b: PieceSymbol[] } = {
    w: [],
    b: [],
  };
  for (const move of moves) {
    try {
      const fullMove = game.move(uciMoveParams(move));
      if (fullMove.captured) {
        capturedPieces[fullMove.color].push(fullMove.captured);
        nonCapturingMovesTemp = 1;
      } else {
        nonCapturingMovesTemp--;
        if (nonCapturingMovesTemp < 0) break;
      }
    } catch {
      return false;
    }
  }

  for (const p of capturedPieces['w'].slice(0)) {
    if (capturedPieces['b'].includes(p)) {
      capturedPieces['b'].splice(capturedPieces['b'].indexOf(p), 1);
      capturedPieces['w'].splice(capturedPieces['w'].indexOf(p), 1);
    }
  }

  if (
    Math.abs(capturedPieces['w'].length - capturedPieces['b'].length) <= 1 &&
    capturedPieces['w'].concat(capturedPieces['b']).every((p) => p === 'p')
  ) {
    return false;
  }

  const endingMaterialDifference = getMaterialDifference(game.fen());

  const materialDiff = endingMaterialDifference - startingMaterialDifference;
  const materialDiffPlayerRelative = whiteToPlay ? materialDiff : -materialDiff;

  return materialDiffPlayerRelative < 0;
};

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const getMaterialDifference = (fen: string): number => {
  const placement = fen.split(' ')[0];
  let total = 0;
  for (const char of placement) {
    const lower = char.toLowerCase() as PieceSymbol;
    const value = PIECE_VALUES[lower];
    if (value === undefined) continue;
    total += char === lower ? -value : value;
  }
  return total;
};

export const isCheck = (fen: string): boolean => {
  const game = new Chess(fen);
  return game.inCheck();
};

/** Opponent pieces that `color` has captured, as piece codes like "bP" / "wQ". */
export const getCapturedPieces = (
  fen: string,
  color: 'w' | 'b',
): { piece: string; count: number }[] => {
  const capturedPieces =
    color === 'w'
      ? [
          { piece: 'p', count: 8 },
          { piece: 'b', count: 2 },
          { piece: 'n', count: 2 },
          { piece: 'r', count: 2 },
          { piece: 'q', count: 1 },
        ]
      : [
          { piece: 'P', count: 8 },
          { piece: 'B', count: 2 },
          { piece: 'N', count: 2 },
          { piece: 'R', count: 2 },
          { piece: 'Q', count: 1 },
        ];

  const fenPiecePlacement = fen.split(' ')[0];

  return capturedPieces.map(({ piece, count }) => {
    const piecesLeftCount = fenPiecePlacement.match(new RegExp(piece, 'g'))?.length;
    const newPiece = pieceFenToSymbol[piece] ?? piece;

    return {
      piece: newPiece,
      count: Math.max(0, count - (piecesLeftCount ?? 0)),
    };
  });
};

const pieceFenToSymbol: Record<string, string | undefined> = {
  p: 'bP',
  b: 'bB',
  n: 'bN',
  r: 'bR',
  q: 'bQ',
  k: 'bK',
  P: 'wP',
  B: 'wB',
  N: 'wN',
  R: 'wR',
  Q: 'wQ',
  K: 'wK',
};

export const getLineEvalLabel = (line: Pick<LineEval, 'cp' | 'mate'>): string => {
  if (line.cp !== undefined) {
    return `${line.cp > 0 ? '+' : ''}${(line.cp / 100).toFixed(2)}`;
  }

  if (line.mate) {
    return `${line.mate > 0 ? '+' : '-'}M${Math.abs(line.mate)}`;
  }

  return '?';
};

export const formatUciPv = (fen: string, uciMoves: string[]): string[] => {
  const castlingRights = fen.split(' ')[2] ?? '-';

  let canWhiteCastleKingSide = castlingRights.includes('K');
  let canWhiteCastleQueenSide = castlingRights.includes('Q');
  let canBlackCastleKingSide = castlingRights.includes('k');
  let canBlackCastleQueenSide = castlingRights.includes('q');

  return uciMoves.map((uci) => {
    if (uci === 'e1h1' && canWhiteCastleKingSide) {
      canWhiteCastleKingSide = false;
      return 'e1g1';
    }
    if (uci === 'e1a1' && canWhiteCastleQueenSide) {
      canWhiteCastleQueenSide = false;
      return 'e1c1';
    }

    if (uci === 'e8h8' && canBlackCastleKingSide) {
      canBlackCastleKingSide = false;
      return 'e8g8';
    }
    if (uci === 'e8a8' && canBlackCastleQueenSide) {
      canBlackCastleQueenSide = false;
      return 'e8c8';
    }

    return uci;
  });
};

export const parseClock = (comment: string | undefined): Clock | undefined => {
  if (!comment) return undefined;

  const match = comment.match(/\[%clk (\d+):(\d+):(\d+)(?:\.(\d*))?\]/);
  if (!match) return undefined;

  return {
    hours: parseInt(match[1], 10),
    minutes: parseInt(match[2], 10),
    seconds: parseInt(match[3], 10),
    tenths: match[4] ? parseInt(match[4], 10) : 0,
  };
};

export const formatClock = (clock: Clock): string => {
  const pad = (n: number) => `0${n}`.slice(-2);
  const main = `${clock.hours ? `${clock.hours}:` : ''}${pad(clock.minutes)}:${pad(clock.seconds)}`;
  const showTenths = !clock.hours && !clock.minutes && clock.seconds <= 20;
  return showTenths ? `${main}.${clock.tenths}` : main;
};

/** Text of a PGN comment without [%clk ...] / [%eval ...] commands. */
export const stripCommentCommands = (comment: string | undefined): string =>
  (comment ?? '').replace(/\[%[^\]]*\]/g, '').trim();

export interface GameMove {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  color: 'w' | 'b';
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  before: string;
  after: string;
  /** Clock of the player who made the move, after the move. */
  clock?: Clock;
  comment?: string;
  isCheck: boolean;
  isCastle: boolean;
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  /** fens[i] is the position after i moves. */
  fens: string[];
  moves: GameMove[];
  /** Clock of the side to move before the first move, if known. */
  initialClocks: { w?: Clock; b?: Clock };
}

export const toGameMove = (move: Move, comment?: string): GameMove => ({
  san: move.san,
  uci: moveToUci(move),
  from: move.from,
  to: move.to,
  color: move.color,
  piece: move.piece,
  captured: move.captured,
  promotion: move.promotion,
  before: move.before,
  after: move.after,
  clock: parseClock(comment),
  comment: stripCommentCommands(comment) || undefined,
  isCheck: move.san.includes('+') || move.san.includes('#'),
  isCastle: move.san.startsWith('O-O'),
});

export const parseGame = (game: Chess): ParsedGame => {
  const history = game.history({ verbose: true });
  const comments = new Map(game.getComments().map(({ fen, comment }) => [fen, comment]));
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(game.getHeaders())) {
    if (typeof value === 'string') headers[key] = value;
  }
  const startFen = history[0]?.before ?? game.fen();
  const moves = history.map((move) => toGameMove(move, comments.get(move.after)));
  const initialClock = parseClock(comments.get(startFen));
  const initialClocks: ParsedGame['initialClocks'] = {};
  if (initialClock) initialClocks[startFen.split(' ')[1] as 'w' | 'b'] = initialClock;
  return {
    headers,
    startFen,
    fens: [startFen, ...moves.map((m) => m.after)],
    moves,
    initialClocks,
  };
};

export const parsePgn = (pgn: string): ParsedGame => parseGame(getGameFromPgn(pgn));

/** Clock shown for `color` at ply `index` (position after `index` moves). */
export const getClockAt = (parsed: ParsedGame, index: number, color: 'w' | 'b'): Clock | undefined => {
  for (let i = Math.min(index, parsed.moves.length) - 1; i >= 0; i--) {
    const move = parsed.moves[i];
    if (move.color === color) return move.clock;
  }
  return parsed.initialClocks[color];
};

export const getResultFromHeaders = (headers: Record<string, string | undefined>): string =>
  headers.Result && headers.Result !== '?' ? headers.Result : '*';

export const sideToMove = (fen: string): 'w' | 'b' => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

export const placementOf = (fen: string): string => fen.split(' ')[0];

/** Position key without move counters, so transpositions match. */
export const positionKey = (fen: string): string => {
  const [placement, turn, castling, ep] = fen.split(' ');
  return `${placement} ${turn} ${castling} ${ep}`;
};

export const getGameOverReason = (game: Chess): string | null => {
  if (game.isCheckmate()) return 'checkmate';
  if (game.isInsufficientMaterial()) return 'insufficient material';
  if (game.isStalemate()) return 'stalemate';
  if (game.isThreefoldRepetition()) return 'threefold repetition';
  if (game.isDrawByFiftyMoves()) return 'fifty-move rule';
  if (game.isDraw()) return 'draw';
  return null;
};
