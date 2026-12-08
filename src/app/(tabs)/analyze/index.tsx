import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { openGame, showGameActions } from '@/components/games/gameActions';
import { GameRow } from '@/components/games/GameRow';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ListRow, ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { useActiveAccount } from '@/hooks/useAccounts';
import { useEngineState } from '@/hooks/useEngineState';
import { listGames } from '@/lib/db/games';
import { queryKeys } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

export default function AnalyzeScreen() {
  const { account, loading } = useActiveAccount();
  const engineState = useEngineState();
  const reviewDepth = useSettings((s) => s.reviewDepth);

  const reviewed = useQuery({
    queryKey: [...queryKeys.games, 'reviewed'],
    queryFn: () => listGames({ analyzedOnly: true, limit: 5 }),
  });
  const recent = useQuery({
    queryKey: [...queryKeys.games, 'recent', account?.id ?? 'all', 8],
    queryFn: () => listGames({ accountId: account?.id, limit: 8 }),
    enabled: !loading,
  });
  const unreviewed = (recent.data ?? []).filter((game) => !game.analyzed);

  return (
    <ScrollScreen>
      <View style={styles.tiles}>
        <Tile
          icon={{ ios: 'square.and.arrow.down', md: 'download' }}
          title="Analyze a game"
          subtitle="PGN, FEN, Lichess link or a player's games"
          onPress={() => router.push('/import')}
        />
        <Tile
          icon={{ ios: 'square.grid.3x3', md: 'grid_on' }}
          title="Analysis board"
          subtitle="Try ideas with Stockfish"
          onPress={() => router.push('/analysis')}
        />
      </View>

      {unreviewed.length ? (
        <ListSection
          title={account ? `Not reviewed yet · ${account.username}` : 'Not reviewed yet'}
          action={<Button title="All games" variant="plain" size="sm" onPress={() => router.navigate('/games')} />}
        >
          {unreviewed.slice(0, 5).map((game) => (
            <GameRow key={game.id} game={game} onPress={openGame} onLongPress={showGameActions} />
          ))}
        </ListSection>
      ) : null}

      {reviewed.data?.length ? (
        <ListSection title="Reviewed games">
          {reviewed.data.map((game) => (
            <GameRow key={game.id} game={game} onPress={openGame} onLongPress={showGameActions} />
          ))}
        </ListSection>
      ) : null}

      <ListSection
        title="Engine"
        footer={`Reviews run at depth ${reviewDepth}. Everything is computed on this device and works offline.`}
      >
        <ListRow
          title={engineState.idName ?? engineState.label}
          subtitle={
            engineState.status === 'ready'
              ? `${engineState.threads} ${engineState.threads === 1 ? 'thread' : 'threads'} · ${engineState.hash} MB hash`
              : engineState.status === 'error' || engineState.status === 'unavailable'
                ? (engineState.error ?? 'Not available')
                : 'Starts when you analyze'
          }
          icon={{ ios: 'cpu', md: 'memory' }}
          onPress={() => router.navigate('/settings/engine')}
        />
      </ListSection>
    </ScrollScreen>
  );
}

function Tile({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Tap
      onPress={onPress}
      style={[styles.tile, { backgroundColor: colors.surface }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
    >
      <View style={[styles.tileIcon, { backgroundColor: colors.accentSoft }]}>
        <Icon ios={icon.ios} md={icon.md} size={20} color={colors.accent} />
      </View>
      <AppText variant="headline" numberOfLines={1}>
        {title}
      </AppText>
      <AppText variant="footnote" tone="secondary" numberOfLines={2}>
        {subtitle}
      </AppText>
    </Tap>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 150,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 3,
    overflow: 'hidden',
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
