import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useReducer, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BoardControls, NAV_ICONS, useKeyboardNavigation } from '@/components/analysis/BoardControls';
import { computeBoardLayout, useMeasuredBox, type BoardLayout } from '@/components/analysis/layout';
import { MOVE_STRIP_HEIGHT, MoveStrip } from '@/components/analysis/MoveStrip';
import { Board, type BoardArrow, type BoardMove } from '@/components/board/Board';
import { ExplorerPanel } from '@/components/explorer/ExplorerPanel';
import { refreshTrainer } from '@/components/trainer/repertoireActions';
import { showActionSheet } from '@/components/ui/ActionSheet';
import { HeaderActions } from '@/components/ui/HeaderActions';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { useAllRepertoiresIndex } from '@/hooks/useRepertoireIndex';
import {
  createMoveLine,
  lineFen,
  lineLastMove,
  lineNext,
  linePlayed,
  moveLineReducer,
} from '@/lib/analysis/line';
import { makeMove, makeUciMove } from '@/lib/analysis/navigator';
import { DEFAULT_POSITION, isFen, positionKey, type GameMove } from '@/lib/chess';
import { addLine, listRepertoires } from '@/lib/db/repertoires';
import { moveFeedback } from '@/lib/feedback';
import { errorMessage, pluralize } from '@/lib/format';
import { getLastOpeningName } from '@/lib/openings';
import { queryKeys } from '@/lib/queryClient';
import { radius, spacing, useAppTheme } from '@/theme';

const OPENING_ROW_HEIGHT = 26;

export default function ExplorerScreen() {
  const params = useLocalSearchParams<{ fen?: string }>();
  const startFen = typeof params.fen === 'string' && isFen(params.fen) ? params.fen.trim() : DEFAULT_POSITION;
  return <ExplorerView key={startFen} startFen={startFen} />;
}

function ExplorerView({ startFen }: { startFen: string }) {
  const { colors } = useAppTheme();
  const [line, dispatch] = useReducer(moveLineReducer, startFen, (fen) => createMoveLine(fen));
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const { box, onLayout } = useMeasuredBox();
  const repIndex = useAllRepertoiresIndex();
  const repertoires = useQuery({ queryKey: queryKeys.repertoires, queryFn: listRepertoires });

  const fen = lineFen(line);
  const played = linePlayed(line);
  const repMoves = repIndex.get(positionKey(fen)) ?? [];
  const repSet = new Set(repMoves.map((move) => move.uci));
  const opening = getLastOpeningName([line.startFen, ...played.map((move) => move.after)]);
  const fromStart = positionKey(line.startFen) === positionKey(DEFAULT_POSITION);

  const play = (move: GameMove | null) => {
    if (!move) return;
    moveFeedback(move);
    dispatch({ type: 'play', move });
  };

  const handlers = {
    first: () => dispatch({ type: 'first' }),
    prev: () => dispatch({ type: 'prev' }),
    next: () => {
      const next = lineNext(line);
      if (next) moveFeedback(next);
      dispatch({ type: 'next' });
    },
    last: () => dispatch({ type: 'last' }),
  };
  useKeyboardNavigation(handlers);

  const addToRepertoire = () => {
    const list = repertoires.data ?? [];
    if (!list.length) {
      showToast('Create a repertoire first, on the Openings tab.');
      return;
    }
    showActionSheet({
      title: 'Add this line to',
      options: list.map((rep) => ({
        key: rep.id,
        label: `${rep.name} (${rep.color === 'w' ? 'White' : 'Black'})`,
      })),
      onSelect: (id) => {
        const rep = list.find((item) => item.id === id);
        if (!rep) return;
        void addLine(
          rep.id,
          DEFAULT_POSITION,
          played.map((move) => move.uci),
        )
          .then((added) => {
            refreshTrainer(rep.id);
            showToast(
              added ? `${pluralize(added, 'move')} added to ${rep.name}` : `Already in ${rep.name}`,
              added ? 'success' : 'info',
            );
          })
          .catch((error: unknown) => showToast(errorMessage(error), 'error'));
      },
    });
  };

  const arrows: BoardArrow[] = repMoves.map((move) => ({
    from: move.uci.slice(0, 2),
    to: move.uci.slice(2, 4),
    color: colors.accent,
    opacity: 0.55,
  }));

  const layout = box
    ? computeBoardLayout(box, { reservedHeight: MOVE_STRIP_HEIGHT, minPanelHeight: 230 })
    : null;

  const strip = (
    <MoveStrip
      moves={line.moves}
      currentPly={line.ply}
      onSelect={(ply) => dispatch({ type: 'goto', ply })}
      emptyLabel="Play a move or pick one from the list"
    />
  );

  const panel = (
    <>
      <View style={styles.openingRow}>
        <AppText variant="footnote" tone={opening ? 'secondary' : 'tertiary'} numberOfLines={1}>
          {opening ?? (line.ply ? 'Unnamed position' : 'Starting position')}
        </AppText>
      </View>
      <ExplorerPanel
        fen={fen}
        onPlayMove={(uci) => play(makeUciMove(fen, uci))}
        repertoireMoves={repSet}
        personalColor={orientation}
        onPersonalColorChange={setOrientation}
      />
    </>
  );

  const renderBoard = (boardLayout: BoardLayout) => (
    <View style={styles.boardColumn}>
      <Board
        fen={fen}
        size={boardLayout.boardSize}
        orientation={orientation}
        interactive
        onMove={(move: BoardMove) => play(makeMove(fen, move))}
        lastMove={lineLastMove(line)}
        arrows={arrows}
      />
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Opening explorer' }} />
      <HeaderActions
        actions={[
          {
            key: 'flip',
            label: 'Flip board',
            icon: NAV_ICONS.flip,
            onPress: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
          },
          {
            key: 'add',
            label: 'Add line to a repertoire',
            icon: { ios: 'text.badge.plus', md: 'playlist_add' },
            inMenu: true,
            disabled: !fromStart || !line.ply,
            onPress: addToRepertoire,
          },
          {
            key: 'analyze',
            label: 'Analyze position',
            icon: { ios: 'cpu', md: 'memory' },
            inMenu: true,
            onPress: () => router.push({ pathname: '/analysis', params: { fen } }),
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
        ]}
      />
      <View style={styles.flex} onLayout={onLayout}>
        {layout ? (
          layout.wide ? (
            <View style={styles.wide}>
              {renderBoard(layout)}
              <View style={[styles.side, { width: layout.panelWidth }]}>
                <View style={[styles.sideStrip, { backgroundColor: colors.surface }]}>{strip}</View>
                <ScrollView style={styles.flex} contentContainerStyle={styles.sidePanel}>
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
          { key: 'first', label: 'Start position', icon: NAV_ICONS.first, onPress: handlers.first, disabled: !line.ply },
          { key: 'prev', label: 'Previous move', icon: NAV_ICONS.prev, onPress: handlers.prev, disabled: !line.ply },
          {
            key: 'next',
            label: 'Next move',
            icon: NAV_ICONS.next,
            onPress: handlers.next,
            disabled: line.ply >= line.moves.length,
          },
          {
            key: 'last',
            label: 'Last move',
            icon: NAV_ICONS.last,
            onPress: handlers.last,
            disabled: line.ply >= line.moves.length,
          },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  boardColumn: {
    alignItems: 'center',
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
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  sidePanel: {
    gap: spacing.xs,
  },
  panel: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  openingRow: {
    height: OPENING_ROW_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});
