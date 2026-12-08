import { describe, expect, it } from '@jest/globals';

import {
  canGoBack,
  canGoForward,
  createNavigator,
  currentFen,
  currentMove,
  inVariation,
  lineToCurrent,
  mainLinePly,
  makeMove,
  makeUciMove,
  moveNumberLabel,
  navigatorReducer,
  type NavigatorAction,
  type NavigatorState,
} from '@/lib/analysis/navigator';
import { DEFAULT_POSITION, parsePgn, type GameMove } from '@/lib/chess';

const GAME = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *');

const run = (state: NavigatorState, ...actions: NavigatorAction[]) =>
  actions.reduce(navigatorReducer, state);

const move = (state: NavigatorState, uci: string): NavigatorAction => {
  const next = makeUciMove(currentFen(state), uci);
  if (!next) throw new Error(`illegal ${uci}`);
  return { type: 'move', move: next };
};

/** Plays UCI moves one after another from the current position. */
const play = (state: NavigatorState, ...ucis: string[]) =>
  ucis.reduce((s, uci) => navigatorReducer(s, move(s, uci)), state);

const sans = (moves: GameMove[]) => moves.map((m) => m.san);

describe('navigator', () => {
  const start = createNavigator(GAME.startFen, GAME.moves);

  it('steps through the main line', () => {
    expect(currentFen(start)).toBe(DEFAULT_POSITION);
    expect(canGoBack(start)).toBe(false);
    const s = run(start, { type: 'next' }, { type: 'next' });
    expect(s.ply).toBe(2);
    expect(currentMove(s)?.san).toBe('e5');
    expect(currentFen(s)).toBe(GAME.fens[2]);
    expect(run(s, { type: 'prev' }).ply).toBe(1);
    expect(run(s, { type: 'last' }).ply).toBe(6);
    expect(canGoForward(run(s, { type: 'last' }))).toBe(false);
    expect(run(s, { type: 'first' }).ply).toBe(0);
    expect(run(start, { type: 'prev' })).toBe(start);
    expect(run(start, { type: 'goto', ply: 99 }).ply).toBe(6);
    expect(run(start, { type: 'goto', ply: -3 }).ply).toBe(0);
  });

  it('follows the main line when its next move is played', () => {
    const s = play(start, 'e2e4', 'e7e5');
    expect(s.ply).toBe(2);
    expect(s.variation).toBeNull();
  });

  it('starts, extends and leaves a variation', () => {
    let s = run(start, { type: 'goto', ply: 2 });
    s = play(s, 'b1c3');
    expect(inVariation(s)).toBe(true);
    expect(mainLinePly(s)).toBeNull();
    expect(s.variation?.fromPly).toBe(2);
    expect(currentMove(s)?.san).toBe('Nc3');

    s = play(s, 'g8f6', 'f2f4');
    expect(sans(s.variation!.moves)).toEqual(['Nc3', 'Nf6', 'f4']);
    expect(sans(lineToCurrent(s))).toEqual(['e4', 'e5', 'Nc3', 'Nf6', 'f4']);

    // Going back and playing something else replaces the rest of the variation.
    s = run(s, { type: 'prev' }, { type: 'prev' });
    expect(s.varPly).toBe(1);
    s = play(s, 'b8c6');
    expect(sans(s.variation!.moves)).toEqual(['Nc3', 'Nc6']);

    // Replaying the variation's own next move just steps into it.
    s = run(s, { type: 'prev' });
    s = play(s, 'b8c6');
    expect(sans(s.variation!.moves)).toEqual(['Nc3', 'Nc6']);
    expect(s.varPly).toBe(2);

    const back = run(s, { type: 'exitVariation' });
    expect(back.variation).toBeNull();
    expect(back.ply).toBe(2);
  });

  it('walks back out of a variation to the main line', () => {
    let s = play(run(start, { type: 'goto', ply: 2 }), 'b1c3');
    s = run(s, { type: 'prev' });
    // At the variation's start: still attached, shows the main-line position.
    expect(s.variation).not.toBeNull();
    expect(inVariation(s)).toBe(false);
    expect(currentFen(s)).toBe(GAME.fens[2]);
    expect(run(s, { type: 'next' }).varPly).toBe(1);
    s = run(s, { type: 'prev' });
    expect(s.variation).toBeNull();
    expect(s.ply).toBe(1);
  });

  it('returns to the main line when its move is played at the variation start', () => {
    let s = play(run(start, { type: 'goto', ply: 2 }), 'b1c3');
    s = run(s, { type: 'prev' });
    s = play(s, 'g1f3');
    expect(s.variation).toBeNull();
    expect(s.ply).toBe(3);
  });

  it('jumps inside the variation and to the main line', () => {
    let s = play(run(start, { type: 'goto', ply: 4 }), 'f1c4', 'f8c5');
    s = run(s, { type: 'gotoVariation', varPly: 1 });
    expect(currentMove(s)?.san).toBe('Bc4');
    s = run(s, { type: 'last' });
    expect(currentMove(s)?.san).toBe('Bc5');
    s = run(s, { type: 'goto', ply: 1 });
    expect(s.variation).toBeNull();
    expect(s.ply).toBe(1);
  });

  it('extends an editable main line and promotes variations', () => {
    const board = createNavigator(DEFAULT_POSITION, [], { editable: true });
    let s = play(board, 'd2d4', 'd7d5', 'c2c4');
    expect(s.variation).toBeNull();
    expect(sans(s.mainLine)).toEqual(['d4', 'd5', 'c4']);
    expect(s.ply).toBe(3);

    s = run(s, { type: 'goto', ply: 2 });
    s = play(s, 'g1f3', 'g8f6');
    expect(sans(s.variation!.moves)).toEqual(['Nf3', 'Nf6']);
    s = run(s, { type: 'promoteVariation' });
    expect(s.variation).toBeNull();
    expect(sans(s.mainLine)).toEqual(['d4', 'd5', 'Nf3', 'Nf6']);
    expect(s.ply).toBe(4);

    // A game's main line is never rewritten.
    const game = play(run(start, { type: 'goto', ply: 6 }), 'b5a4');
    expect(game.variation?.fromPly).toBe(6);
    expect(run(game, { type: 'promoteVariation' })).toBe(game);
  });

  it('builds moves and labels', () => {
    expect(makeMove(DEFAULT_POSITION, { from: 'e2', to: 'e5' })).toBeNull();
    const promo = makeMove('8/P7/8/8/8/8/8/k6K w - - 0 1', { from: 'a7', to: 'a8', promotion: 'q' });
    expect(promo?.san).toBe('a8=Q+');
    expect(moveNumberLabel(DEFAULT_POSITION, 'w')).toBe('1.');
    expect(moveNumberLabel(GAME.fens[3], 'b')).toBe('2…');
  });
});
