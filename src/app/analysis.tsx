import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useReducer, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { BoardControls, NAV_ICONS, useKeyboardNavigation } from '@/components/analysis/BoardControls';
import { EngineLines } from '@/components/analysis/EngineLines';
import { EVAL_BAR_WIDTH, EvalBar } from '@/components/analysis/EvalBar';
import { EvalGraph } from '@/components/analysis/EvalGraph';
import { computeBoardLayout, useMeasuredBox, type BoardLayout } from '@/components/analysis/layout';
import { MOVE_STRIP_HEIGHT, MoveStrip } from '@/components/analysis/MoveStrip';
import { MoveFeedback } from '@/components/analysis/MoveFeedback';
import { PLAYER_BAR_HEIGHT, PlayerBar } from '@/components/analysis/PlayerBar';
import { ReviewCard } from '@/components/analysis/ReviewCard';
import { ReviewSummary } from '@/components/analysis/ReviewSummary';
import { VariationCard } from '@/components/analysis/VariationCard';
import { Board, type BoardArrow, type BoardMove } from '@/components/board/Board';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeaderActions, type HeaderAction } from '@/components/ui/HeaderActions';
import { Screen } from '@/components/ui/Screen';
import { showToast } from '@/components/ui/Toast';
import { AppText } from '@/components/ui/Text';
import { useEngineState } from '@/hooks/useEngineState';
import { useGameReview } from '@/hooks/useGameReview';
import { usePositionEval } from '@/hooks/usePositionEval';
import {
  canGoBack,
  canGoForward,
  createNavigator,
  currentFen,
  currentMove,
  mainLinePly,
  makeMove,
  makeUciMove,
  navigatorReducer,
  type NavigatorState,
} from '@/lib/analysis/navigator';
import {
  DEFAULT_POSITION,
  getClockAt,
  getLineEvalLabel,
  isFen,
  movesToPgn,
  parsePgn,
  uciLineToSan,
  type ParsedGame,
} from '@/lib/chess';
import { confirmAsync } from '@/lib/dialogs';
import { getAnalysis, getGame, saveGame, type GameListItem } from '@/lib/db/games';
import { moveFeedback } from '@/lib/feedback';
import { errorMessage } from '@/lib/format';
import { getLastOpeningName } from '@/lib/openings';
import { invalidateGameData, queryKeys } from '@/lib/queryClient';
import { importPgnGame } from '@/lib/sync/importers';
import { useSettings } from '@/state/settings';
import { CLASSIFICATION_COLORS, spacing, useAppTheme } from '@/theme';
import { MoveClassification, type GameEval, type PositionEval } from '@/types/chess';

/** Classifications where the played move was (one of) the best: no "better move" arrow. */
const NO_BETTER_MOVE: ReadonlySet<MoveClassification> = new Set([
  MoveClassification.Best,
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Opening,
  MoveClassification.Forced,
]);

const emptyGame = (startFen: string): ParsedGame => ({
  headers: {},
  startFen,
  fens: [startFen],
  moves: [],
  initialClocks: {},
});

export default function AnalysisScreen() {
  const params = useLocalSearchParams<{ gameId?: string; fen?: string }>();
  const gameId = typeof params.gameId === 'string' && params.gameId ? params.gameId : undefined;

  const game = useQuery({
    queryKey: queryKeys.game(gameId ?? ''),
    queryFn: () => getGame(gameId ?? ''),
    enabled: !!gameId,
  });
  const analysis = useQuery({
    queryKey: queryKeys.analysis(gameId ?? ''),
    queryFn: () => getAnalysis(gameId ?? ''),
    enabled: !!gameId,
  });

  if (!gameId) {
    const fen = typeof params.fen === 'string' && isFen(params.fen) ? params.fen.trim() : DEFAULT_POSITION;
    return <AnalysisView key={`board:${fen}`} startFen={fen} />;
  }

  if (game.isPending || analysis.isPending) {
    return (
      <Screen style={styles.center}>
        <Stack.Screen options={{ title: 'Game review' }} />
        <ActivityIndicator />
      </Screen>
    );
  }

  if (!game.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Game review' }} />
        <EmptyState
          icon={{ ios: 'questionmark.square.dashed', md: 'help_center' }}
          title="Game not found"
          message="It may have been deleted from this device."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return <AnalysisView key={gameId} game={game.data} storedEval={analysis.data ?? null} />;
}

interface ViewProps {
  game?: GameListItem;
  storedEval?: GameEval | null;
  /** Analysis board start position (no game). */
  startFen?: string;
}

function AnalysisView({ game, storedEval = null, startFen }: ViewProps) {
  const { colors } = useAppTheme();
  const settings = useSettings(
    useShallow((s) => ({
      depth: s.depth,
      multiPv: s.multiPv,
      reviewDepth: s.reviewDepth,
      useCloudEval: s.useCloudEval,
      showBestMoveArrow: s.showBestMoveArrow,
      showPlayerMoveIcon: s.showPlayerMoveIcon,
      showEvalBar: s.showEvalBar,
      showEngineLines: s.showEngineLines,
      set: s.set,
    })),
  );
  const engineState = useEngineState();

  const parsed = useMemo<ParsedGame | null>(() => {
    if (!game) return emptyGame(startFen ?? DEFAULT_POSITION);
    try {
      return parsePgn(game.pgn);
    } catch {
      return null;
    }
  }, [game, startFen]);

  const [nav, dispatch] = useReducer(navigatorReducer, undefined, () =>
    parsed
      ? createNavigator(parsed.startFen, parsed.moves, { editable: !game })
      : createNavigator(DEFAULT_POSITION, [], { editable: false }),
  );
  const [orientation, setOrientation] = useState<'w' | 'b'>(game?.userColor ?? 'w');
  const review = useGameReview(game?.id);
  const { box, onLayout } = useMeasuredBox();

  const fen = currentFen(nav);
  const ply = mainLinePly(nav);
  const lastMove = currentMove(nav);
  const mainFens = useMemo(() => [nav.startFen, ...nav.mainLine.map((move) => move.after)], [nav.startFen, nav.mainLine]);
  const movers = useMemo(() => nav.mainLine.map((move) => move.color), [nav.mainLine]);

  // A stored review only applies to the exact moves it was made for.
  const reviewed = storedEval && storedEval.positions.length === mainFens.length ? storedEval : null;
  const positionReview: PositionEval | undefined = reviewed && ply !== null ? reviewed.positions[ply] : undefined;

  const engineAvailable = engineState.status !== 'unavailable' && engineState.status !== 'error';
  const liveWanted =
    settings.showEngineLines ||
    (!positionReview && (settings.showEvalBar || settings.showBestMoveArrow));
  const live = usePositionEval(fen, {
    enabled: engineAvailable && liveWanted && !review.running,
    depth: settings.depth,
    multiPv: settings.multiPv,
    useCloud: settings.useCloudEval,
  });

  // ---- navigation --------------------------------------------------------------------

  const peekNext = (state: NavigatorState) =>
    state.variation ? state.variation.moves[state.varPly] : state.mainLine[state.ply];

  const handlers = {
    first: () => dispatch({ type: 'first' }),
    prev: () => dispatch({ type: 'prev' }),
    next: () => {
      const next = peekNext(nav);
      if (next) moveFeedback(next);
      dispatch({ type: 'next' });
    },
    last: () => dispatch({ type: 'last' }),
  };
  useKeyboardNavigation(handlers);

  const goTo = (target: number) => dispatch({ type: 'goto', ply: target });

  const playMove = (move: BoardMove) => {
    const gameMove = makeMove(fen, move);
    if (!gameMove) return;
    moveFeedback(gameMove);
    dispatch({ type: 'move', move: gameMove });
  };

  const playUci = (uci: string) => {
    const gameMove = makeUciMove(fen, uci);
    if (!gameMove) return;
    moveFeedback(gameMove);
    dispatch({ type: 'move', move: gameMove });
  };

  /** Goes back one move and plays the engine's choice instead. */
  const showBestInstead = (targetPly: number, uci: string) => {
    const before = mainFens[targetPly - 1];
    const gameMove = before ? makeUciMove(before, uci) : null;
    if (!gameMove) return;
    dispatch({ type: 'goto', ply: targetPly - 1 });
    moveFeedback(gameMove);
    dispatch({ type: 'move', move: gameMove });
  };

  // ---- review ---------------------------------------------------------------------------

  const startReview = () => {
    if (!game) return;
    void review
      .start({
        fens: mainFens,
        uciMoves: nav.mainLine.map((move) => move.uci),
        ratings: { white: game.whiteElo, black: game.blackElo },
      })
      .then((result) => {
        if (result) showToast('Review ready', 'success', { ios: 'checkmark.seal.fill', md: 'verified' });
      });
  };

  // ---- board decorations -----------------------------------------------------------------

  const arrows: BoardArrow[] = [];
  let betterMove: { uci: string; san: string } | undefined;
  if (reviewed && ply !== null && ply > 0 && positionReview) {
    const before = reviewed.positions[ply - 1];
    const bestUci = before?.bestMove ?? before?.lines[0]?.pv[0];
    const played = nav.mainLine[ply - 1];
    const classification = positionReview.moveClassification;
    if (bestUci && played && bestUci !== played.uci && classification && !NO_BETTER_MOVE.has(classification)) {
      const san = uciLineToSan(mainFens[ply - 1], [bestUci])[0];
      if (san) betterMove = { uci: bestUci, san };
    }
    if (betterMove && settings.showBestMoveArrow) {
      arrows.push({
        from: betterMove.uci.slice(0, 2),
        to: betterMove.uci.slice(2, 4),
        color: CLASSIFICATION_COLORS[MoveClassification.Best],
      });
    }
  } else if (settings.showBestMoveArrow && !positionReview) {
    const uci = live?.eval.lines[0]?.pv[0];
    if (uci) arrows.push({ from: uci.slice(0, 2), to: uci.slice(2, 4), color: colors.accent, opacity: 0.7 });
  }

  const badge =
    settings.showPlayerMoveIcon && lastMove && positionReview?.moveClassification
      ? { square: lastMove.to, classification: positionReview.moveClassification }
      : null;

  const barEval = positionReview ?? live?.eval ?? null;
  const lines = live?.eval.lines.length ? live.eval.lines : (positionReview?.lines ?? []);

  // ---- players -------------------------------------------------------------------------------

  const headers = parsed?.headers ?? {};
  const players = {
    w: {
      name: game?.white ?? headers.White ?? 'White',
      rating: game?.whiteElo,
      title: game?.whiteTitle,
    },
    b: {
      name: game?.black ?? headers.Black ?? 'Black',
      rating: game?.blackElo,
      title: game?.blackTitle,
    },
  };
  const top: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottom: 'w' | 'b' = orientation;
  const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const clockOf = (color: 'w' | 'b') => (parsed && ply !== null && game ? getClockAt(parsed, ply, color) : undefined);

  const opening =
    positionReview?.opening ??
    (ply !== null ? getLastOpeningName(mainFens.slice(0, ply + 1)) : undefined) ??
    game?.opening;

  // ---- header ----------------------------------------------------------------------------------

  const pgn = () =>
    game?.pgn ??
    movesToPgn(nav.startFen, nav.mainLine, { Event: 'ViChess analysis', Site: 'ViChess', White: 'White', Black: 'Black' });

  const saveToLibrary = async () => {
    try {
      const imported = importPgnGame(pgn(), { source: 'pgn' });
      if (!imported) throw new Error('This game could not be saved.');
      const id = await saveGame(imported.record);
      invalidateGameData();
      showToast('Saved to your games', 'success');
      router.replace({ pathname: '/analysis', params: { gameId: id } });
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const site = game?.url?.includes('lichess.org') ? 'Lichess' : game?.url?.includes('chess.com') ? 'Chess.com' : undefined;
  const actions: HeaderAction[] = [
    {
      key: 'flip',
      label: 'Flip board',
      icon: NAV_ICONS.flip,
      onPress: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
    },
    ...(!game && nav.mainLine.length
      ? [
          {
            key: 'save',
            label: 'Save to my games',
            icon: { ios: 'tray.and.arrow.down', md: 'save' } as const,
            inMenu: true,
            onPress: () => void saveToLibrary(),
          },
        ]
      : []),
    {
      key: 'copy-pgn',
      label: 'Copy PGN',
      icon: { ios: 'doc.on.doc', md: 'content_copy' },
      inMenu: true,
      onPress: () => {
        void Clipboard.setStringAsync(pgn()).then(() => showToast('PGN copied', 'success'));
      },
    },
    {
      key: 'copy-fen',
      label: 'Copy position (FEN)',
      icon: { ios: 'square.on.square', md: 'content_paste' },
      inMenu: true,
      onPress: () => {
        void Clipboard.setStringAsync(fen).then(() => showToast('FEN copied', 'success'));
      },
    },
    {
      key: 'share',
      label: 'Share PGN',
      icon: { ios: 'square.and.arrow.up', md: 'share' },
      inMenu: true,
      onPress: () => {
        const text = pgn();
        // Browsers without a share sheet: copy instead.
        void Share.share({ message: text }).catch(() =>
          Clipboard.setStringAsync(text).then(() => showToast('PGN copied', 'success')),
        );
      },
    },
    ...(game?.url && site
      ? [
          {
            key: 'open',
            label: `Open on ${site}`,
            icon: { ios: 'safari', md: 'open_in_new' } as const,
            inMenu: true,
            onPress: () => void WebBrowser.openBrowserAsync(game.url ?? ''),
          },
        ]
      : []),
    ...(game && reviewed && !review.running
      ? [
          {
            key: 'rereview',
            label: 'Review again',
            icon: { ios: 'arrow.clockwise', md: 'refresh' } as const,
            inMenu: true,
            onPress: () => {
              void confirmAsync(
                'Review the game again?',
                `Stockfish runs again at depth ${settings.reviewDepth} and replaces the current review.`,
                { confirmLabel: 'Review' },
              ).then((ok) => ok && startReview());
            },
          },
        ]
      : []),
    {
      key: 'arrow',
      label: 'Best move arrow',
      icon: { ios: 'arrow.up.right', md: 'north_east' },
      inMenu: true,
      checked: settings.showBestMoveArrow,
      onPress: () => settings.set({ showBestMoveArrow: !settings.showBestMoveArrow }),
    },
    {
      key: 'lines',
      label: 'Engine lines',
      icon: { ios: 'list.bullet', md: 'format_list_bulleted' },
      inMenu: true,
      checked: settings.showEngineLines,
      onPress: () => settings.set({ showEngineLines: !settings.showEngineLines }),
    },
    {
      key: 'bar',
      label: 'Evaluation bar',
      icon: { ios: 'chart.bar.fill', md: 'bar_chart' },
      inMenu: true,
      checked: settings.showEvalBar,
      onPress: () => settings.set({ showEvalBar: !settings.showEvalBar }),
    },
  ];

  const title = game ? 'Game review' : 'Analysis board';

  if (!parsed) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <EmptyState
          icon={{ ios: 'exclamationmark.triangle', md: 'warning' }}
          title="This game can't be read"
          message="Its PGN is not valid."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  // ---- panel -------------------------------------------------------------------------------------

  const engineMessage = !engineAvailable
    ? (engineState.error ?? 'The engine is not available on this device.')
    : review.running
      ? 'Paused while the review runs.'
      : undefined;

  const panel: ReactNode[] = [];
  if (nav.variation) {
    panel.push(
      <VariationCard
        key="variation"
        variation={nav.variation}
        varPly={nav.varPly}
        onSelect={(varPly) => dispatch({ type: 'gotoVariation', varPly })}
        onExit={() => dispatch({ type: 'exitVariation' })}
        exitLabel={game ? 'Back to game' : 'Back to main line'}
        onPromote={game ? undefined : () => dispatch({ type: 'promoteVariation' })}
      />,
    );
  }
  if (game && !reviewed && nav.mainLine.length) {
    panel.push(
      <ReviewCard
        key="review"
        running={review.running}
        progress={review.progress}
        error={review.error}
        depth={settings.reviewDepth}
        engineLabel={engineState.label}
        onStart={startReview}
        onCancel={review.cancel}
      />,
    );
  }
  if (reviewed && ply === 0) {
    panel.push(
      <ReviewSummary
        key="summary"
        gameEval={reviewed}
        movers={movers}
        white={players.w.name}
        black={players.b.name}
      />,
      <Button key="start" title="Start review" icon={NAV_ICONS.next} onPress={handlers.next} block />,
    );
  }
  if (reviewed && ply !== null && ply > 0 && positionReview) {
    const move = nav.mainLine[ply - 1];
    panel.push(
      <MoveFeedback
        key="feedback"
        move={move}
        classification={positionReview.moveClassification}
        evalLabel={positionReview.lines[0] ? getLineEvalLabel(positionReview.lines[0]) : undefined}
        bestSan={betterMove?.san}
        opening={positionReview.opening}
        onShowBest={betterMove ? () => showBestInstead(ply, betterMove.uci) : undefined}
      />,
    );
  }
  if (settings.showEngineLines) {
    panel.push(
      <EngineLines
        key="lines"
        fen={fen}
        lines={lines}
        multiPv={settings.multiPv}
        running={!!live && !live.done}
        engineLabel={engineState.label}
        message={engineMessage}
        onPlayMove={playUci}
      />,
    );
  }
  if (reviewed) {
    panel.push(<EvalGraph key="graph" positions={reviewed.positions} currentPly={ply} onSelect={goTo} />);
  }
  if (opening || (game && ply === nav.mainLine.length && nav.mainLine.length)) {
    panel.push(
      <GameInfo
        key="info"
        opening={opening}
        result={ply === nav.mainLine.length ? game?.result : undefined}
        termination={ply === nav.mainLine.length ? game?.termination : undefined}
      />,
    );
  }

  const strip = (
    <MoveStrip
      moves={nav.mainLine}
      currentPly={ply}
      branchPly={nav.variation ? nav.variation.fromPly : null}
      classifications={reviewed?.positions.map((position) => position?.moveClassification)}
      onSelect={goTo}
    />
  );

  const renderBoard = (layout: BoardLayout) => (
    <View style={styles.boardColumn}>
      <View style={{ width: layout.boardSize + (settings.showEvalBar ? EVAL_BAR_WIDTH + spacing.xs : 0) }}>
        <PlayerBar
          {...players[top]}
          color={top}
          fen={fen}
          clock={clockOf(top)}
          active={sideToMove === top && !!clockOf(top)}
        />
        <View style={styles.boardRow}>
          {settings.showEvalBar ? (
            <EvalBar positionEval={barEval} orientation={orientation} height={layout.boardSize} />
          ) : null}
          <Board
            fen={fen}
            size={layout.boardSize}
            orientation={orientation}
            interactive
            onMove={playMove}
            lastMove={lastMove}
            arrows={arrows}
            badge={badge}
          />
        </View>
        <PlayerBar
          {...players[bottom]}
          color={bottom}
          fen={fen}
          clock={clockOf(bottom)}
          active={sideToMove === bottom && !!clockOf(bottom)}
        />
      </View>
    </View>
  );

  const layout = box
    ? computeBoardLayout(box, {
        reservedHeight: MOVE_STRIP_HEIGHT + PLAYER_BAR_HEIGHT * 2 + spacing.sm,
        minPanelHeight: 150,
        sideWidth: settings.showEvalBar ? EVAL_BAR_WIDTH + spacing.xs : 0,
      })
    : null;

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <HeaderActions actions={actions} />
      <View style={styles.flex} onLayout={onLayout}>
        {layout ? (
          layout.wide ? (
            <View style={styles.wide}>
              {renderBoard(layout)}
              <View style={[styles.side, { width: layout.panelWidth }]}>
                <View style={[styles.sideStrip, { backgroundColor: colors.surface }]}>{strip}</View>
                <ScrollView style={styles.flex} contentContainerStyle={styles.panel}>
                  {panel}
                </ScrollView>
              </View>
            </View>
          ) : (
            <>
              {strip}
              {renderBoard(layout)}
              <ScrollView style={styles.flex} contentContainerStyle={styles.panel}>
                {panel}
              </ScrollView>
            </>
          )
        ) : null}
      </View>
      <BoardControls
        buttons={[
          { key: 'first', label: 'First move', icon: NAV_ICONS.first, onPress: handlers.first, disabled: !canGoBack(nav) },
          { key: 'prev', label: 'Previous move', icon: NAV_ICONS.prev, onPress: handlers.prev, disabled: !canGoBack(nav) },
          { key: 'next', label: 'Next move', icon: NAV_ICONS.next, onPress: handlers.next, disabled: !canGoForward(nav) },
          { key: 'last', label: 'Last move', icon: NAV_ICONS.last, onPress: handlers.last, disabled: !canGoForward(nav) },
        ]}
      />
    </Screen>
  );
}

function GameInfo({ opening, result, termination }: { opening?: string; result?: string; termination?: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.info, { backgroundColor: colors.surface }]}>
      {opening ? (
        <AppText variant="footnote" tone="secondary" numberOfLines={2}>
          {opening}
        </AppText>
      ) : null}
      {result && result !== '*' ? (
        <AppText variant="subhead" weight="700">
          {result}
          {termination ? (
            <AppText variant="footnote" tone="secondary">
              {` · ${termination}`}
            </AppText>
          ) : null}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  boardColumn: {
    alignItems: 'center',
  },
  boardRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  wide: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
  },
  side: {
    gap: spacing.md,
  },
  sideStrip: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  panel: {
    padding: spacing.md,
    gap: spacing.md,
  },
  info: {
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
});
