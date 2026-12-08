import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BoardControls, NAV_ICONS, type ControlButton } from '@/components/analysis/BoardControls';
import { computeBoardLayout, useMeasuredBox } from '@/components/analysis/layout';
import { MOVE_STRIP_HEIGHT, MoveStrip } from '@/components/analysis/MoveStrip';
import { PLAYER_BAR_HEIGHT, PlayerBar } from '@/components/analysis/PlayerBar';
import { Board, type BoardMove } from '@/components/board/Board';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeaderActions } from '@/components/ui/HeaderActions';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { useActiveAccount } from '@/hooks/useAccounts';
import { makeMove, makeUciMove } from '@/lib/analysis/navigator';
import { confirmAsync } from '@/lib/dialogs';
import { saveGame } from '@/lib/db/games';
import { getBotMove } from '@/lib/engine/analysis';
import { moveFeedback } from '@/lib/feedback';
import { errorMessage } from '@/lib/format';
import { getLastOpeningName } from '@/lib/openings';
import { invalidateGameData } from '@/lib/queryClient';
import { importPgnGame } from '@/lib/sync/importers';
import { botGamePgn, replayBotGame, takeBackCount, useBotGame, type BotGame } from '@/state/botGame';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

/** Shortest time the computer "thinks", so its replies don't feel instant. */
const MIN_THINK_MS = 450;

/** Back to the game setup in the Play tab. */
const goToSetup = () => (router.canGoBack() ? router.back() : router.replace('/play'));

export default function BotGameScreen() {
  const game = useBotGame((s) => s.game);
  if (!game) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Play the computer' }} />
        <EmptyState
          icon={{ ios: 'cpu', md: 'smart_toy' }}
          title="No game in progress"
          message="Pick a level and a color to start a game against Stockfish."
          actionLabel="Set up a game"
          onAction={() => goToSetup()}
        />
      </Screen>
    );
  }
  return <BotGameView key={game.id} game={game} />;
}

const REASON_LABELS: Record<string, string> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  stalemate: 'Stalemate',
  'insufficient material': 'Insufficient material',
  'threefold repetition': 'Threefold repetition',
  'fifty-move rule': 'Fifty-move rule',
  draw: 'Draw',
};

/** Saves a finished game to the library (once) and returns its id. */
async function saveFinishedGame(game: BotGame, playerName: string): Promise<string> {
  if (game.savedId) return game.savedId;
  const imported = importPgnGame(botGamePgn(game, playerName), {
    id: `bot:${game.id}`,
    source: 'bot',
    userColor: game.playerColor,
  });
  if (!imported) throw new Error('This game could not be saved.');
  const id = await saveGame(imported.record);
  useBotGame.getState().markSaved(game.id, id);
  invalidateGameData();
  return id;
}

function BotGameView({ game }: { game: BotGame }) {
  const { colors } = useAppTheme();
  const { account } = useActiveAccount();
  const addMove = useBotGame((s) => s.addMove);
  const takeBack = useBotGame((s) => s.takeBack);
  const resign = useBotGame((s) => s.resign);
  const startGame = useBotGame((s) => s.start);
  const playColor = useSettings((s) => s.playColor);
  const { box, onLayout } = useMeasuredBox();

  const replay = useMemo(() => replayBotGame(game), [game]);
  const [orientation, setOrientation] = useState<'w' | 'b'>(game.playerColor);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [botError, setBotError] = useState<{ fen: string; message: string } | null>(null);
  /** Bumped by "Retry" to ask the computer again for the same position. */
  const [attempt, setAttempt] = useState(0);

  const botColor = game.playerColor === 'w' ? 'b' : 'w';
  const turn = replay.chess.turn();
  const botTurn = !replay.over && turn === botColor;
  const playerName = account?.username ?? 'You';
  const failed = botError?.fen === replay.fen ? botError.message : null;

  // The computer's reply.
  useEffect(() => {
    if (!botTurn || attempt < 0) return;
    const controller = new AbortController();
    const started = Date.now();
    const fen = replay.fen;
    getBotMove(fen, game.botElo, { signal: controller.signal })
      .then(async (uci) => {
        const wait = MIN_THINK_MS - (Date.now() - started);
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        if (controller.signal.aborted) return;
        const move = uci ? makeUciMove(fen, uci) : null;
        if (!uci || !move) {
          setBotError({ fen, message: 'Stockfish did not find a move.' });
          return;
        }
        moveFeedback(move);
        addMove(game.id, uci);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setBotError({ fen, message: errorMessage(error) });
      });
    return () => controller.abort();
  }, [botTurn, replay.fen, game.id, game.botElo, addMove, attempt]);

  // Finished games go to the library so they can be reviewed later.
  const finished = replay.over && game.moves.length >= 2;
  useEffect(() => {
    if (!finished || game.savedId) return;
    saveFinishedGame(game, playerName).catch(() => undefined);
  }, [finished, game, playerName]);

  const viewing = viewPly !== null && viewPly < replay.moves.length ? viewPly : null;
  const shownFen = viewing !== null ? replay.fens[viewing] : replay.fen;
  const shownMove = viewing !== null ? replay.moves[viewing - 1] : replay.moves[replay.moves.length - 1];

  const onMove = (move: BoardMove) => {
    if (botTurn || replay.over || viewing !== null) return;
    const gameMove = makeMove(replay.fen, move);
    if (!gameMove) return;
    moveFeedback(gameMove);
    addMove(game.id, gameMove.uci);
  };

  const review = async () => {
    try {
      const id = await saveFinishedGame(game, playerName);
      router.replace({ pathname: '/analysis', params: { gameId: id } });
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const rematch = () => {
    const color = playColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : playColor;
    startGame({ elo: game.botElo, color });
  };

  const confirmResign = async () => {
    const ok = await confirmAsync('Resign this game?', undefined, { confirmLabel: 'Resign', destructive: true });
    if (ok) resign(game.id);
  };

  const canTakeBack = !game.resigned && takeBackCount(game) > 0;

  const status = (() => {
    if (replay.over) {
      const reason = replay.reason ?? 'draw';
      if (!replay.winner) return `Draw · ${REASON_LABELS[reason] ?? reason}`;
      const youWon = replay.winner === game.playerColor;
      return `${youWon ? 'You won' : 'Stockfish won'} ${REASON_LABELS[reason] ?? ''}`.trim();
    }
    if (failed) return failed;
    if (botTurn) return 'Stockfish is thinking…';
    return replay.chess.inCheck() ? 'Check! Your move' : 'Your move';
  })();

  const opening = getLastOpeningName(replay.fens);

  const playButtons: ControlButton[] = [
    {
      key: 'takeback',
      label: 'Take back',
      icon: { ios: 'arrow.uturn.backward', md: 'undo' },
      onPress: () => {
        setViewPly(null);
        setBotError(null);
        takeBack(game.id);
      },
      disabled: !canTakeBack,
      showLabel: true,
    },
    {
      key: 'flip',
      label: 'Flip',
      icon: NAV_ICONS.flip,
      onPress: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
      showLabel: true,
    },
    {
      key: 'resign',
      label: 'Resign',
      icon: { ios: 'flag.fill', md: 'flag' },
      onPress: () => void confirmResign(),
      disabled: replay.over,
      showLabel: true,
    },
  ];
  const overButtons: ControlButton[] = [
    {
      key: 'review',
      label: 'Review',
      icon: { ios: 'chart.xyaxis.line', md: 'monitoring' },
      onPress: () => void review(),
      disabled: game.moves.length < 2,
      showLabel: true,
      primary: true,
    },
    {
      key: 'rematch',
      label: 'Rematch',
      icon: { ios: 'arrow.triangle.2.circlepath', md: 'replay' },
      onPress: rematch,
      showLabel: true,
    },
    {
      key: 'new',
      label: 'New game',
      icon: { ios: 'plus', md: 'add' },
      onPress: () => goToSetup(),
      showLabel: true,
    },
  ];

  const layout = box
    ? computeBoardLayout(box, {
        reservedHeight: MOVE_STRIP_HEIGHT + PLAYER_BAR_HEIGHT * 2 + spacing.sm,
        minPanelHeight: 96,
      })
    : null;

  const top = orientation === 'w' ? 'b' : 'w';
  const bottom = orientation;
  const playerInfo = (color: 'w' | 'b') =>
    color === botColor
      ? { name: 'Stockfish', rating: game.botElo, status: botTurn ? 'thinking…' : undefined }
      : { name: playerName, rating: undefined, status: undefined };

  const panel = (
    <View style={styles.panel}>
      <View style={[styles.status, { backgroundColor: colors.surface }]}>
        {replay.over ? (
          <Icon
            ios={replay.winner === game.playerColor ? 'trophy.fill' : replay.winner ? 'flag.fill' : 'equal.circle.fill'}
            md={replay.winner === game.playerColor ? 'emoji_events' : replay.winner ? 'flag' : 'drag_handle'}
            size={22}
            color={replay.winner === game.playerColor ? colors.warning : colors.textSecondary}
          />
        ) : null}
        <View style={styles.flex}>
          <AppText variant="headline" numberOfLines={2}>
            {status}
          </AppText>
          {opening ? (
            <AppText variant="footnote" tone="secondary" numberOfLines={1}>
              {opening}
            </AppText>
          ) : null}
        </View>
        {failed && !replay.over ? (
          <Button
            title="Retry"
            size="sm"
            variant="tinted"
            onPress={() => {
              setBotError(null);
              setAttempt((n) => n + 1);
            }}
          />
        ) : null}
      </View>
      {viewing !== null ? (
        <Button
          title="Back to the game"
          icon={{ ios: 'arrow.uturn.forward', md: 'redo' }}
          variant="tinted"
          onPress={() => setViewPly(null)}
          block
        />
      ) : null}
    </View>
  );

  const board = layout ? (
    <View style={styles.boardColumn}>
      <View style={{ width: layout.boardSize }}>
        <PlayerBar {...playerInfo(top)} color={top} fen={shownFen} />
        <Board
          fen={shownFen}
          size={layout.boardSize}
          orientation={orientation}
          interactive={!replay.over && viewing === null}
          playerColor={game.playerColor}
          onMove={onMove}
          lastMove={shownMove}
        />
        <PlayerBar {...playerInfo(bottom)} color={bottom} fen={shownFen} />
      </View>
    </View>
  ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: `Stockfish · ${game.botElo}` }} />
      <HeaderActions
        actions={[
          {
            key: 'new',
            label: 'New game',
            icon: { ios: 'plus', md: 'add' },
            inMenu: true,
            onPress: () => goToSetup(),
          },
          {
            key: 'abandon',
            label: 'Abandon game',
            icon: { ios: 'trash', md: 'delete' },
            inMenu: true,
            destructive: true,
            disabled: replay.over,
            onPress: () => {
              void confirmAsync('Abandon this game?', 'It is not saved.', {
                confirmLabel: 'Abandon',
                destructive: true,
              }).then((ok) => {
                if (!ok) return;
                goToSetup();
                useBotGame.getState().clear();
              });
            },
          },
        ]}
      />
      <View style={styles.flex} onLayout={onLayout}>
        {layout?.wide ? (
          <View style={styles.wide}>
            {board}
            <View style={[styles.side, { width: layout.panelWidth }]}>
              <View style={[styles.strip, { backgroundColor: colors.surface }]}>
                <MoveStrip
                  moves={replay.moves}
                  currentPly={viewing ?? replay.moves.length}
                  onSelect={(ply) => setViewPly(ply === replay.moves.length ? null : ply)}
                  emptyLabel={game.playerColor === 'w' ? 'Your move: you have White' : 'Stockfish plays first'}
                />
              </View>
              {panel}
            </View>
          </View>
        ) : layout ? (
          <>
            <MoveStrip
              moves={replay.moves}
              currentPly={viewing ?? replay.moves.length}
              onSelect={(ply) => setViewPly(ply === replay.moves.length ? null : ply)}
              emptyLabel={game.playerColor === 'w' ? 'Your move: you have White' : 'Stockfish plays first'}
            />
            {board}
            <ScrollView style={styles.flex}>{panel}</ScrollView>
          </>
        ) : null}
      </View>
      <BoardControls buttons={replay.over ? overButtons : playButtons} />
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
  strip: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  panel: {
    padding: spacing.md,
    gap: spacing.md,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
});
