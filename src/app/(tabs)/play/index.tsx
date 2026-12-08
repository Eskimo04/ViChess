import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Board } from '@/components/board/Board';
import { openGame, showGameActions } from '@/components/games/gameActions';
import { GameRow } from '@/components/games/GameRow';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { Slider } from '@/components/ui/Slider';
import { AppText } from '@/components/ui/Text';
import { confirmAsync } from '@/lib/dialogs';
import { listGames } from '@/lib/db/games';
import { BOT_MAX_ELO, BOT_MIN_ELO, ENGINE_MIN_ELO } from '@/lib/engine/analysis';
import { queryKeys } from '@/lib/queryClient';
import { replayBotGame, useBotGame } from '@/state/botGame';
import { useSettings, type ColorChoice } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

const COLORS: { value: ColorChoice; label: string }[] = [
  { value: 'w', label: 'White' },
  { value: 'random', label: 'Random' },
  { value: 'b', label: 'Black' },
];

const LEVELS: { below: number; name: string }[] = [
  { below: 800, name: 'Beginner' },
  { below: 1200, name: 'Casual player' },
  { below: 1600, name: 'Club player' },
  { below: 2000, name: 'Strong club player' },
  { below: 2400, name: 'Expert' },
  { below: 2800, name: 'Master' },
  { below: Infinity, name: 'Super grandmaster' },
];

const levelName = (elo: number) => LEVELS.find((level) => elo < level.below)?.name ?? 'Stockfish';

const ELO_STEP = 10;

export default function PlayScreen() {
  const game = useBotGame((s) => s.game);
  const start = useBotGame((s) => s.start);
  const clear = useBotGame((s) => s.clear);
  const botElo = useSettings((s) => s.botElo);
  const playColor = useSettings((s) => s.playColor);
  const setSettings = useSettings((s) => s.set);
  const [preview, setPreview] = useState<number | null>(null);
  const elo = preview ?? botElo;

  const recent = useQuery({
    queryKey: [...queryKeys.games, 'bot'],
    queryFn: () => listGames({ source: 'bot', limit: 10 }),
  });

  const replay = useMemo(() => (game ? replayBotGame(game) : null), [game]);
  const inProgress = !!game && !!replay && !replay.over && game.moves.length > 0;

  const play = async () => {
    if (inProgress) {
      const ok = await confirmAsync('Start a new game?', 'Your game in progress will be abandoned.', {
        confirmLabel: 'New game',
        destructive: true,
      });
      if (!ok) return;
    }
    const color = playColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : playColor;
    start({ elo: botElo, color });
    router.push('/bot-game');
  };

  const changeElo = (delta: number) =>
    setSettings({ botElo: Math.min(BOT_MAX_ELO, Math.max(BOT_MIN_ELO, botElo + delta)) });

  return (
    <ScrollScreen>
      {game && replay && inProgress ? (
        <ContinueCard
          fen={replay.fen}
          lastMove={replay.moves[replay.moves.length - 1]}
          orientation={game.playerColor}
          elo={game.botElo}
          moves={replay.moves.length}
          yourTurn={replay.chess.turn() === game.playerColor}
          onContinue={() => router.push('/bot-game')}
          onAbandon={() => {
            void confirmAsync('Abandon this game?', 'It is not saved.', {
              confirmLabel: 'Abandon',
              destructive: true,
            }).then((ok) => ok && clear());
          }}
        />
      ) : null}

      <Card style={styles.setup}>
        <View style={styles.setupHeader}>
          <View style={styles.flex}>
            <AppText variant="title2">Play Stockfish</AppText>
            <AppText variant="footnote" tone="secondary">
              Runs on your device, so it works offline.
            </AppText>
          </View>
        </View>

        <View style={styles.levelRow}>
          <IconButton
            icon={{ ios: 'minus', md: 'remove' }}
            accessibilityLabel="Lower level"
            filled
            size={36}
            onPress={() => changeElo(-ELO_STEP * 5)}
            disabled={botElo <= BOT_MIN_ELO}
          />
          <View style={styles.level}>
            <AppText variant="largeTitle" style={styles.elo}>
              {elo}
            </AppText>
            <AppText variant="subhead" tone="secondary">
              {levelName(elo)}
            </AppText>
          </View>
          <IconButton
            icon={{ ios: 'plus', md: 'add' }}
            accessibilityLabel="Higher level"
            filled
            size={36}
            onPress={() => changeElo(ELO_STEP * 5)}
            disabled={botElo >= BOT_MAX_ELO}
          />
        </View>
        <Slider
          value={elo}
          min={BOT_MIN_ELO}
          max={BOT_MAX_ELO}
          step={ELO_STEP}
          onChanging={setPreview}
          onChange={(value) => {
            setPreview(null);
            setSettings({ botElo: value });
          }}
          accessibilityLabel="Computer strength"
          formatValue={(value) => `${value} Elo, ${levelName(value)}`}
        />
        <View style={styles.scale}>
          <AppText variant="caption" tone="tertiary">
            {BOT_MIN_ELO}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {BOT_MAX_ELO}
          </AppText>
        </View>

        <View style={styles.field}>
          <AppText variant="subhead" tone="secondary" weight="600">
            You play
          </AppText>
          <Segmented options={COLORS} value={playColor} onChange={(value) => setSettings({ playColor: value })} />
        </View>

        <Button title="Play" icon={{ ios: 'play.fill', md: 'play_arrow' }} size="lg" onPress={() => void play()} block />
        {elo < ENGINE_MIN_ELO ? (
          <AppText variant="footnote" tone="tertiary" align="center">
            Below {ENGINE_MIN_ELO}, Stockfish plays deliberately weaker moves to match the level.
          </AppText>
        ) : null}
      </Card>

      {recent.data?.length ? (
        <ListSection title="Your games against the computer">
          {recent.data.map((item) => (
            <GameRow key={item.id} game={item} onPress={openGame} onLongPress={showGameActions} />
          ))}
        </ListSection>
      ) : null}
    </ScrollScreen>
  );
}

interface ContinueProps {
  fen: string;
  lastMove?: { from: string; to: string };
  orientation: 'w' | 'b';
  elo: number;
  moves: number;
  yourTurn: boolean;
  onContinue: () => void;
  onAbandon: () => void;
}

function ContinueCard({ fen, lastMove, orientation, elo, moves, yourTurn, onContinue, onAbandon }: ContinueProps) {
  const { colors } = useAppTheme();
  return (
    <Card style={styles.continue} onPress={onContinue} accessibilityLabel="Continue your game against Stockfish">
      <View style={styles.thumb}>
        <Board fen={fen} size={104} orientation={orientation} lastMove={lastMove} showCoordinates={false} animate={false} />
      </View>
      <View style={styles.continueText}>
        <AppText variant="caption" tone="accent" weight="700">
          GAME IN PROGRESS
        </AppText>
        <AppText variant="headline" numberOfLines={1}>
          vs Stockfish {elo}
        </AppText>
        <AppText variant="footnote" tone="secondary">
          Move {Math.ceil(moves / 2)} · {yourTurn ? 'Your move' : 'Stockfish to move'}
        </AppText>
        <View style={styles.continueButtons}>
          <Button title="Continue" size="sm" onPress={onContinue} />
          <Button title="Abandon" size="sm" variant="plain" destructive onPress={onAbandon} />
        </View>
      </View>
      <View style={[styles.turnDot, { backgroundColor: yourTurn ? colors.success : colors.textTertiary }]} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  setup: {
    gap: spacing.lg,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  level: {
    alignItems: 'center',
  },
  elo: {
    fontVariant: ['tabular-nums'],
  },
  scale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -spacing.md,
    paddingHorizontal: 4,
  },
  field: {
    gap: spacing.sm,
  },
  continue: {
    flexDirection: 'row',
    gap: spacing.lg,
    alignItems: 'center',
  },
  thumb: {
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  continueText: {
    flex: 1,
    gap: 2,
  },
  continueButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  turnDot: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
