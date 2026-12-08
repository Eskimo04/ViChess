import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AccountCard, syncWithFeedback } from '@/components/accounts/AccountCard';
import { openGame, showGameActions } from '@/components/games/gameActions';
import { GameRow } from '@/components/games/GameRow';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HeaderActions, type HeaderAction } from '@/components/ui/HeaderActions';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { useActiveAccount } from '@/hooks/useAccounts';
import { useAutoSync } from '@/hooks/useAutoSync';
import { PLATFORM_LABELS, type Account } from '@/lib/db/accounts';
import { countGames, listGames } from '@/lib/db/games';
import { listRepertoires } from '@/lib/db/repertoires';
import { gamePerspective, RESULT_LABELS } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';
import { useSyncEntry } from '@/state/sync';
import { radius, spacing, useAppTheme } from '@/theme';

const RECENT_COUNT = 6;

export default function HomeScreen() {
  const { account, accounts, loading } = useActiveAccount();
  const syncEntry = useSyncEntry(account?.id);
  useAutoSync(account);

  const accountKey = account?.id ?? 'all';
  const recent = useQuery({
    queryKey: [...queryKeys.games, 'recent', accountKey],
    queryFn: () => listGames({ accountId: account?.id, limit: RECENT_COUNT }),
    enabled: !loading,
  });
  const total = useQuery({
    queryKey: [...queryKeys.games, 'count', accountKey],
    queryFn: () => countGames(account?.id),
    enabled: !!account,
  });
  const repertoires = useQuery({ queryKey: queryKeys.repertoires, queryFn: listRepertoires });

  const games = recent.data ?? [];
  const lastGame = games[0];
  const due = (repertoires.data ?? []).reduce((sum, rep) => sum + rep.due, 0);
  const newCards = (repertoires.data ?? []).reduce((sum, rep) => sum + rep.newCards, 0);

  return (
    <>
      <AccountMenu accounts={accounts} active={account} />
      <ScrollScreen
        refreshing={!!syncEntry?.running}
        onRefresh={account ? () => void syncWithFeedback(account) : undefined}
      >
        {account ? (
          <AccountCard account={account} gameCount={total.data} />
        ) : loading ? null : (
          <WelcomeCard />
        )}

        <View style={styles.grid}>
          <QuickAction
            icon={{ ios: 'chart.xyaxis.line', md: 'monitoring' }}
            title="Review last game"
            subtitle={lastGame ? lastGameLabel(lastGame) : 'No games yet'}
            disabled={!lastGame}
            onPress={() => lastGame && openGame(lastGame)}
          />
          <QuickAction
            icon={{ ios: 'cpu', md: 'smart_toy' }}
            title="Play computer"
            subtitle={<BotSubtitle />}
            onPress={() => router.navigate('/play')}
          />
          <QuickAction
            icon={{ ios: 'rectangle.stack', md: 'style' }}
            title="Drill openings"
            subtitle={
              repertoires.data?.length
                ? due
                  ? `${due} due for review`
                  : newCards
                    ? `${newCards} new to learn`
                    : 'All caught up'
                : 'Build a repertoire'
            }
            badge={due || undefined}
            onPress={() => (repertoires.data?.length ? router.push('/drill') : router.navigate('/openings'))}
          />
          <QuickAction
            icon={{ ios: 'square.and.arrow.down', md: 'download' }}
            title="Analyze a game"
            subtitle="Paste a PGN or FEN"
            onPress={() => router.push('/import')}
          />
        </View>

        {games.length ? (
          <ListSection
            title="Recent games"
            action={<Button title="See all" variant="plain" size="sm" onPress={() => router.push('/games')} />}
          >
            {games.map((game) => (
              <GameRow key={game.id} game={game} onPress={openGame} onLongPress={showGameActions} />
            ))}
          </ListSection>
        ) : account && recent.isSuccess && !syncEntry?.running ? (
          <Card>
            <AppText variant="headline">No games yet</AppText>
            <AppText variant="callout" tone="secondary" style={styles.cardText}>
              Pull down to import the latest games of {account.username}.
            </AppText>
          </Card>
        ) : null}
      </ScrollScreen>
    </>
  );
}

function lastGameLabel(game: Parameters<typeof gamePerspective>[0]) {
  const view = gamePerspective(game);
  if (!view.userColor) return `${game.white} – ${game.black}`;
  return `${game.userResult ? `${RESULT_LABELS[game.userResult]} ` : ''}vs ${view.opponent}`;
}

function BotSubtitle() {
  const elo = useSettings((s) => s.botElo);
  return <>{`Level ${elo} Elo · offline`}</>;
}

/** Switch accounts, add one, or manage them from the header. */
function AccountMenu({ accounts, active }: { accounts: Account[]; active: Account | undefined }) {
  const setSettings = useSettings((s) => s.set);
  const actions: HeaderAction[] = [
    ...accounts.map((item) => ({
      key: item.id,
      label: `${item.username} · ${PLATFORM_LABELS[item.platform]}`,
      icon: { ios: 'person.crop.circle', md: 'account_circle' } as IconName,
      checked: item.id === active?.id,
      inMenu: true,
      onPress: () => setSettings({ activeAccountId: item.id }),
    })),
    {
      key: 'add',
      label: 'Link an account',
      icon: { ios: 'plus', md: 'add' },
      inMenu: true,
      onPress: () => router.push('/link-account'),
    },
    ...(accounts.length
      ? [
          {
            key: 'manage',
            label: 'Manage accounts',
            icon: { ios: 'gearshape', md: 'manage_accounts' } as IconName,
            inMenu: true,
            onPress: () => router.navigate('/settings'),
          },
        ]
      : []),
  ];
  return (
    <HeaderActions
      actions={actions}
      menuIcon={{ ios: 'person.crop.circle', md: 'account_circle' }}
      menuLabel="Accounts"
    />
  );
}

function WelcomeCard() {
  const { colors } = useAppTheme();
  return (
    <Card style={styles.welcome}>
      <View style={[styles.welcomeIcon, { backgroundColor: colors.accentSoft }]}>
        <Icon ios="person.crop.circle.badge.plus" md="person_add" size={30} color={colors.accent} />
      </View>
      <AppText variant="title2">Welcome to ViChess</AppText>
      <AppText variant="callout" tone="secondary">
        Link your Chess.com or Lichess account to import your games, review them with Stockfish on your phone and
        train the openings you actually play.
      </AppText>
      <Button title="Link an account" onPress={() => router.push('/link-account')} block />
      <AppText variant="footnote" tone="tertiary" align="center">
        You can also paste a PGN, play the computer or build a repertoire without an account.
      </AppText>
    </Card>
  );
}

interface QuickActionProps {
  icon: IconName;
  title: string;
  subtitle: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  badge?: number;
}

function QuickAction({ icon, title, subtitle, onPress, disabled, badge }: QuickActionProps) {
  const { colors } = useAppTheme();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      style={[styles.action, { backgroundColor: colors.surface }]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.actionTop}>
        <View style={[styles.actionIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon ios={icon.ios} md={icon.md} size={19} color={colors.accent} />
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: colors.danger }]}>
            <AppText variant="caption" color="#FFFFFF" weight="700">
              {badge > 99 ? '99+' : badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="headline" numberOfLines={1}>
        {title}
      </AppText>
      <AppText variant="footnote" tone="secondary" numberOfLines={1}>
        {subtitle}
      </AppText>
    </Tap>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  action: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 150,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 3,
    overflow: 'hidden',
  },
  actionTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcome: {
    gap: spacing.md,
  },
  welcomeIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    marginTop: spacing.xs,
  },
});
