import { Chess } from 'chess.js';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_POSITION, getGameOverReason, setGameHeaders, toGameMove, uciMoveParams, type GameMove } from '@/lib/chess';
import { randomId } from '@/lib/id';
import { kvStorage } from './storage';

/** A game against the computer; kept across app restarts. */
export interface BotGame {
  id: string;
  startFen: string;
  /** Moves played so far, in UCI. */
  moves: string[];
  botElo: number;
  playerColor: 'w' | 'b';
  startedAt: number;
  resigned?: 'w' | 'b';
  /** Library id once the finished game was saved. */
  savedId?: string;
  takebacks: number;
}

interface BotGameStore {
  game: BotGame | null;
  start: (options: { elo: number; color: 'w' | 'b' }) => BotGame;
  addMove: (id: string, uci: string) => void;
  /** Takes back the player's last move (and the computer's answer). */
  takeBack: (id: string) => void;
  resign: (id: string) => void;
  markSaved: (id: string, savedId: string) => void;
  clear: () => void;
}

export const useBotGame = create<BotGameStore>()(
  persist(
    (set, get) => ({
      game: null,
      start: ({ elo, color }) => {
        const game: BotGame = {
          id: randomId(),
          startFen: DEFAULT_POSITION,
          moves: [],
          botElo: elo,
          playerColor: color,
          startedAt: Date.now(),
          takebacks: 0,
        };
        set({ game });
        return game;
      },
      addMove: (id, uci) => {
        const game = get().game;
        if (!game || game.id !== id || game.resigned) return;
        set({ game: { ...game, moves: [...game.moves, uci] } });
      },
      takeBack: (id) => {
        const game = get().game;
        if (!game || game.id !== id || game.resigned) return;
        const count = takeBackCount(game);
        if (!count) return;
        set({ game: { ...game, moves: game.moves.slice(0, -count), takebacks: game.takebacks + 1, savedId: undefined } });
      },
      resign: (id) => {
        const game = get().game;
        if (!game || game.id !== id || game.resigned) return;
        set({ game: { ...game, resigned: game.playerColor } });
      },
      markSaved: (id, savedId) => {
        const game = get().game;
        if (!game || game.id !== id) return;
        set({ game: { ...game, savedId } });
      },
      clear: () => set({ game: null }),
    }),
    {
      name: 'vichess-bot-game',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      partialize: ({ game }) => ({ game }),
    },
  ),
);

/** Side to move after `moves` plies from the start position. */
const turnAfter = (game: Pick<BotGame, 'startFen' | 'moves'>): 'w' | 'b' => {
  const first = game.startFen.split(' ')[1] === 'b' ? 'b' : 'w';
  return game.moves.length % 2 === 0 ? first : first === 'w' ? 'b' : 'w';
};

/** Plies to remove so it is the player's turn before their last move. */
export const takeBackCount = (game: Pick<BotGame, 'startFen' | 'moves' | 'playerColor'>): number => {
  const turn = turnAfter(game);
  // Computer to move: only the player's move is undone.
  const count = turn === game.playerColor ? 2 : 1;
  // The player's first move must exist (with Black, the computer's first move stays).
  const firstPlayerPly = (game.startFen.split(' ')[1] === 'b' ? 'b' : 'w') === game.playerColor ? 0 : 1;
  return game.moves.length - count >= firstPlayerPly ? count : 0;
};

export interface ReplayedGame {
  chess: Chess;
  moves: GameMove[];
  fens: string[];
  fen: string;
  over: boolean;
  /** "checkmate", "stalemate", ..., "resignation" */
  reason: string | null;
  winner: 'w' | 'b' | null;
}

/** Plays the stored moves on a board (stopping at the first illegal one). */
export const replayBotGame = (game: Pick<BotGame, 'startFen' | 'moves' | 'resigned'>): ReplayedGame => {
  const chess = new Chess(game.startFen);
  const moves: GameMove[] = [];
  for (const uci of game.moves) {
    try {
      moves.push(toGameMove(chess.move(uciMoveParams(uci))));
    } catch {
      break;
    }
  }
  const fen = chess.fen();
  const boardReason = getGameOverReason(chess);
  const reason = boardReason ?? (game.resigned ? 'resignation' : null);
  const winner: 'w' | 'b' | null =
    boardReason === 'checkmate'
      ? chess.turn() === 'w'
        ? 'b'
        : 'w'
      : !boardReason && game.resigned
        ? game.resigned === 'w'
          ? 'b'
          : 'w'
        : null;
  return {
    chess,
    moves,
    fens: [game.startFen, ...moves.map((move) => move.after)],
    fen,
    over: reason !== null,
    reason,
    winner,
  };
};

/** PGN of a game against the computer, with players and result. */
export const botGamePgn = (game: BotGame, playerName: string): string => {
  const { chess } = replayBotGame(game);
  const bot = { name: `Stockfish ${game.botElo}`, rating: game.botElo };
  const you = { name: playerName };
  setGameHeaders(chess, {
    white: game.playerColor === 'w' ? you : bot,
    black: game.playerColor === 'b' ? you : bot,
    resigned: game.resigned,
    event: `Game vs Stockfish ${game.botElo}`,
  });
  return chess.pgn();
};
