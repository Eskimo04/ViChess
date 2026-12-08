import { parseChessComGameUrl } from '@/lib/api/chesscom';
import { parseLichessGameUrl } from '@/lib/api/lichess';
import { isFen } from '@/lib/chess';
import { splitPgnGames, summarizePgn } from '@/lib/sync/importers';

export type DetectedInput =
  | { kind: 'empty' }
  | { kind: 'fen'; fen: string }
  | { kind: 'lichess'; id: string }
  | { kind: 'chesscom-link' }
  /** Games that can be read; `invalid` counts the ones that can't. */
  | { kind: 'pgn'; games: string[]; invalid: number }
  | { kind: 'unknown' };

/** What pasted text looks like: a FEN, a game link or PGN games. */
export const detectInput = (raw: string): DetectedInput => {
  const text = raw.trim();
  if (!text) return { kind: 'empty' };
  if (/^https?:\/\//i.test(text) || /^(www\.)?(lichess\.org|chess\.com)\//i.test(text)) {
    const lichess = parseLichessGameUrl(text);
    if (lichess) return { kind: 'lichess', id: lichess };
    if (parseChessComGameUrl(text) || /chess\.com/i.test(text)) return { kind: 'chesscom-link' };
    return { kind: 'unknown' };
  }
  if (isFen(text)) return { kind: 'fen', fen: text };
  const parts = splitPgnGames(text);
  const games = parts.filter((pgn) => summarizePgn(pgn) !== null);
  return games.length ? { kind: 'pgn', games, invalid: parts.length - games.length } : { kind: 'unknown' };
};
