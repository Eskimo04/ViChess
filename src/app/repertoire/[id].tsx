import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useReducer, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { BoardControls, NAV_ICONS, useKeyboardNavigation } from '@/components/analysis/BoardControls';
import { computeBoardLayout, useMeasuredBox, type BoardLayout } from '@/components/analysis/layout';
import { MOVE_STRIP_HEIGHT, MoveStrip } from '@/components/analysis/MoveStrip';
import { Board, type BoardArrow, type BoardMove } from '@/components/board/Board';
import { ExplorerPanel } from '@/components/explorer/ExplorerPanel';
import { refreshTrainer, runRepertoireAction } from '@/components/trainer/repertoireActions';
import { repertoireQuery } from '@/components/trainer/repertoireQuery';
import { showActionSheet } from '@/components/ui/ActionSheet';
import { IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeaderActions } from '@/components/ui/HeaderActions';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { promptText } from '@/components/ui/TextPrompt';
import { showToast } from '@/components/ui/Toast';
import {
  createMoveLine,
  lineFen,
  lineLastMove,
  lineNext,
  linePlayed,
  moveLineReducer,
  uciToGameMoves,
} from '@/lib/analysis/line';
import { makeMove, makeUciMove, moveNumberLabel } from '@/lib/analysis/navigator';
import { DEFAULT_POSITION, positionKey, sideToMove, type GameMove } from '@/lib/chess';
import { confirmAsync } from '@/lib/dialogs';
import {
  addLine,
  removeMove,
  setMoveComment,
  type Repertoire,
} from '@/lib/db/repertoires';
import { moveFeedback } from '@/lib/feedback';
import { errorMessage, pluralize } from '@/lib/format';
import { getLastOpeningName } from '@/lib/openings';
import {
  buildRepIndex,
  findPathTo,
  getRepStats,
  pgnToUciLine,
  reachablePositions,
  sanLineToUci,
  type RepMove,
} from '@/lib/trainer/repertoire';
import { radius, spacing, useAppTheme } from '@/theme';

const OPPONENT_ARROW = '#8E8E93';

export default function RepertoireScreen() {
  const params = useLocalSearchParams<{ id: string; fen?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const query = useQuery(repertoireQuery(id));


  if (query.isPending) {
    return (
      <Screen style={styles.center}>
        <Stack.Screen options={{ title: 'Repertoire' }} />
        <ActivityIndicator />
      </Screen>
    );
  }
  if (!query.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Repertoire' }} />
        <EmptyState
          icon={{ ios: 'questionmark.folder', md: 'folder_off' }}
          title="Repertoire not found"
          message="It may have been deleted."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }
  return (
    <Builder
      key={id}
      repertoire={query.data.repertoire}
      moves={query.data.moves}
      target={typeof params.fen === 'string' ? params.fen : undefined}
    />
  );
}

function Builder({ repertoire, moves, target }: { repertoire: Repertoire; moves: RepMove[]; target?: string }) {
  const { colors } = useAppTheme();
  const index = useMemo(() => buildRepIndex(moves), [moves]);
  const stats = useMemo(() => getRepStats(index, repertoire.color), [index, repertoire.color]);
  const [line, dispatch] = useReducer(moveLineReducer, null, () => {
    // Opened from a report: start at that position.
    const path = target ? findPathTo(index, positionKey(target)) : null;
    return createMoveLine(DEFAULT_POSITION, path ? uciToGameMoves(DEFAULT_POSITION, path) : []);
  });
  const [orientation, setOrientation] = useState<'w' | 'b'>(repertoire.color);
  const { box, onLayout } = useMeasuredBox();

  const fen = lineFen(line);
  const key = positionKey(fen);
  const played = linePlayed(line);
  const here = index.get(key) ?? [];
  const yourTurn = sideToMove(fen) === repertoire.color;
  const opening = getLastOpeningName([DEFAULT_POSITION, ...played.map((move) => move.after)]);
  const inRepertoire = (move: Pick<GameMove, 'before' | 'uci'>) =>
    (index.get(positionKey(move.before)) ?? []).some((item) => item.uci === move.uci);

  // ---- editing -----------------------------------------------------------------------------

  /** Adds the path to a new move; Undo removes it again (with anything after it). */
  const addPath = async (path: GameMove[]) => {
    const firstNew = path.findIndex((move) => !inRepertoire(move));
    if (firstNew < 0) return;
    const last = path[path.length - 1];
    try {
      const added = await addLine(
        repertoire.id,
        DEFAULT_POSITION,
        path.map((move) => move.uci),
      );
      refreshTrainer(repertoire.id);
      if (!added) return;
      const undo = async () => {
        try {
          await removeMove(repertoire.id, path[firstNew].before, path[firstNew].uci);
          refreshTrainer(repertoire.id);
          dispatch({ type: 'set', moves: path.slice(0, firstNew) });
        } catch (error) {
          showToast(errorMessage(error), 'error');
        }
      };
      showToast(
        `${moveNumberLabel(last.before, last.color)} ${last.san} added`,
        'success',
        { ios: 'checkmark.circle.fill', md: 'check_circle' },
        { label: 'Undo', onPress: () => void undo() },
      );
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const play = (move: GameMove | null) => {
    if (!move) return;
    moveFeedback(move);
    dispatch({ type: 'play', move });
    if (!inRepertoire(move)) void addPath([...played, move]);
  };

  const deleteMove = async (move: RepMove) => {
    const rest = moves.filter((item) => !(item.fen === move.fen && item.uci === move.uci));
    const reachable = reachablePositions(buildRepIndex(rest));
    const removed = 1 + rest.filter((item) => !reachable.has(item.fen)).length;
    const ok = await confirmAsync(
      removed > 1 ? `Delete ${move.san} and the ${removed - 1} moves after it?` : `Delete ${move.san}?`,
      'Its drill progress is removed too.',
      { confirmLabel: 'Delete', destructive: true },
    );
    if (!ok) return;
    try {
      await removeMove(repertoire.id, move.fen, move.uci);
      refreshTrainer(repertoire.id);
      if (lineNext(line)?.uci === move.uci) dispatch({ type: 'set', moves: played });
      showToast(removed > 1 ? `${pluralize(removed, 'move')} deleted` : `${move.san} deleted`);
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const editComment = async (move: RepMove) => {
    const text = await promptText({
      title: move.comment ? 'Edit note' : 'Add a note',
      message: `A reminder shown with ${move.san} in drills.`,
      initialValue: move.comment,
      placeholder: 'e.g. Aim for f5 next',
      allowEmpty: true,
      multiline: true,
      maxLength: 400,
    });
    if (text === null) return;
    try {
      await setMoveComment(repertoire.id, move.fen, move.uci, text);
      refreshTrainer(repertoire.id);
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const moveActions = (move: RepMove) =>
    showActionSheet({
      title: move.san,
      options: [
        {
          key: 'note',
          label: move.comment ? 'Edit note' : 'Add a note',
          icon: { ios: 'note.text', md: 'sticky_note_2' },
        },
        { key: 'delete', label: 'Delete move', icon: { ios: 'trash', md: 'delete' }, destructive: true },
      ],
      onSelect: (action) => {
        if (action === 'note') void editComment(move);
        if (action === 'delete') void deleteMove(move);
      },
    });

  const importMoves = async () => {
    const text = await promptText({
      title: 'Import moves',
      message: 'Paste a PGN or moves like "1. e4 e5 2. Nf3 Nc6". Only the main line is added.',
      placeholder: '1. e4 e5 2. Nf3',
      confirmLabel: 'Import',
      multiline: true,
      maxLength: 20000,
    });
    if (!text) return;
    let uci: string[] = [];
    try {
      uci = pgnToUciLine(text);
    } catch {
      uci = [];
    }
    if (!uci.length) {
      try {
        uci = sanLineToUci(text);
      } catch {
        uci = [];
      }
    }
    if (!uci.length) {
      showToast('No moves found in that text.', 'error');
      return;
    }
    try {
      const added = await addLine(repertoire.id, DEFAULT_POSITION, uci);
      refreshTrainer(repertoire.id);
      dispatch({ type: 'set', moves: uciToGameMoves(DEFAULT_POSITION, uci) });
      showToast(added ? `${pluralize(added, 'move')} added` : 'These moves are already in the repertoire', added ? 'success' : 'info');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  // ---- navigation ------------------------------------------------------------------------------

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

  // ---- view ------------------------------------------------------------------------------------

  const arrows: BoardArrow[] = here.map((move) => ({
    from: move.uci.slice(0, 2),
    to: move.uci.slice(2, 4),
    color: yourTurn ? colors.accent : OPPONENT_ARROW,
    opacity: yourTurn ? 0.75 : 0.6,
  }));
  const repSet = new Set(here.map((move) => move.uci));

  const layout = box ? computeBoardLayout(box, { reservedHeight: MOVE_STRIP_HEIGHT, minPanelHeight: 210 }) : null;

  const strip = (
    <MoveStrip
      moves={line.moves}
      currentPly={line.ply}
      onSelect={(ply) => dispatch({ type: 'goto', ply })}
      emptyLabel={repertoire.color === 'w' ? 'Play your first move on the board' : "Play White's first move to answer it"}
    />
  );

  const panel = (
    <>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.turnDot, { backgroundColor: yourTurn ? colors.accent : OPPONENT_ARROW }]} />
          <AppText variant="subhead" weight="700" style={styles.flex}>
            {yourTurn ? 'Your move' : "Opponent's replies"}
          </AppText>
          {opening ? (
            <AppText variant="caption" tone="tertiary" numberOfLines={1} style={styles.opening}>
              {opening}
            </AppText>
          ) : null}
        </View>
        {here.length ? (
          here.map((move) => (
            <RepMoveRow
              key={move.uci}
              move={move}
              fen={fen}
              yours={yourTurn}
              onPress={() => play(makeUciMove(fen, move.uci))}
              onMore={() => moveActions(move)}
            />
          ))
        ) : (
          <AppText variant="footnote" tone="secondary">
            {yourTurn
              ? line.ply === 0
                ? 'Play your first move on the board, or pick one from the explorer below.'
                : 'Play the move you want to learn here. You can add more than one.'
              : 'Add the moves you expect from your opponent. The explorer shows what is played most.'}
          </AppText>
        )}
        {yourTurn && here.length > 1 ? (
          <AppText variant="caption" tone="tertiary">
            Drills accept any of these moves.
          </AppText>
        ) : null}
      </View>

      <ExplorerPanel
        fen={fen}
        onPlayMove={(uci) => play(makeUciMove(fen, uci))}
        repertoireMoves={repSet}
        personalColor={repertoire.color}
      />

      <View style={[styles.card, styles.statsCard, { backgroundColor: colors.surface }]}>
        <Stat label="Moves" value={stats.moves} />
        <Stat label="To drill" value={stats.yourPositions} />
        <Stat label="Lines" value={stats.leaves} />
        <Stat label="Deepest" value={Math.ceil(stats.maxDepth / 2)} suffix=" moves" />
      </View>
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
      <Stack.Screen options={{ title: repertoire.name }} />
      <HeaderActions
        actions={[
          {
            key: 'flip',
            label: 'Flip board',
            icon: NAV_ICONS.flip,
            onPress: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
          },
          {
            key: 'drill',
            label: 'Drill this repertoire',
            icon: { ios: 'play.fill', md: 'play_arrow' },
            inMenu: true,
            disabled: !stats.yourPositions,
            onPress: () => void runRepertoireAction('drill', repertoire),
          },
          {
            key: 'import',
            label: 'Import moves (PGN)',
            icon: { ios: 'square.and.arrow.down', md: 'download' },
            inMenu: true,
            onPress: () => void importMoves(),
          },
          {
            key: 'check',
            label: 'Engine check',
            icon: { ios: 'cpu', md: 'memory' },
            inMenu: true,
            disabled: !moves.length,
            onPress: () => void runRepertoireAction('check', repertoire),
          },
          {
            key: 'rename',
            label: 'Rename',
            icon: { ios: 'pencil', md: 'edit' },
            inMenu: true,
            onPress: () => void runRepertoireAction('rename', repertoire),
          },
          {
            key: 'delete',
            label: 'Delete repertoire',
            icon: { ios: 'trash', md: 'delete' },
            inMenu: true,
            destructive: true,
            onPress: () => void runRepertoireAction('delete', repertoire, { onDeleted: () => router.back() }),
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

function RepMoveRow({
  move,
  fen,
  yours,
  onPress,
  onMore,
}: {
  move: RepMove;
  fen: string;
  yours: boolean;
  onPress: () => void;
  onMore: () => void;
}) {
  const { colors } = useAppTheme();
  const color = sideToMove(fen);
  return (
    <View style={[styles.moveRow, { backgroundColor: colors.surfaceAlt }]}>
      <Tap
        onPress={onPress}
        onLongPress={onMore}
        accessibilityRole="button"
        accessibilityLabel={`${move.san}${move.comment ? `. Note: ${move.comment}` : ''}`}
        style={styles.moveMain}
      >
        <View style={styles.moveTitle}>
          <AppText variant="footnote" tone="tertiary">
            {moveNumberLabel(fen, color)}
          </AppText>
          <AppText variant="headline" color={yours ? colors.accent : colors.text}>
            {move.san}
          </AppText>
          {move.comment ? <Icon ios="note.text" md="sticky_note_2" size={13} color={colors.textTertiary} /> : null}
        </View>
        {move.comment ? (
          <AppText variant="footnote" tone="secondary" numberOfLines={2}>
            {move.comment}
          </AppText>
        ) : null}
      </Tap>
      <IconButton
        icon={{ ios: 'ellipsis', md: 'more_horiz' }}
        accessibilityLabel={`Actions for ${move.san}`}
        onPress={onMore}
        size={36}
        color={colors.textSecondary}
      />
    </View>
  );
}

function Stat({ label, value, suffix = '' }: { label: string; value: number; suffix?: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="headline">{`${value.toLocaleString()}${value ? suffix : ''}`}</AppText>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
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
    gap: spacing.md,
  },
  panel: {
    padding: spacing.md,
    gap: spacing.md,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  turnDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  opening: {
    flexShrink: 1,
    maxWidth: '55%',
  },
  moveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingRight: spacing.xs,
  },
  moveMain: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  moveTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statsCard: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  stat: {
    alignItems: 'center',
    gap: 2,
  },
});
