import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AccountAvatar, TitleBadge } from '@/components/accounts/AccountAvatar';
import { RatingTiles, SyncLine, syncWithFeedback } from '@/components/accounts/AccountCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeaderActions } from '@/components/ui/HeaderActions';
import { ListRow, ListSection } from '@/components/ui/List';
import { Screen, ScrollScreen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { profileUrl } from '@/config';
import { useAccounts } from '@/hooks/useAccounts';
import { getLichessAuth } from '@/lib/auth/lichessAuth';
import { SignInCancelledError, signInWithLichess, signOutOfLichess } from '@/lib/auth/lichessOAuth';
import { confirmAsync } from '@/lib/dialogs';
import { PLATFORM_LABELS, removeAccount, reorderAccounts, type Account } from '@/lib/db/accounts';
import { countGames, deleteGamesOfAccount } from '@/lib/db/games';
import { errorMessage, pluralize } from '@/lib/format';
import { invalidateGameData, queryKeys } from '@/lib/queryClient';
import { afterAccountTasks } from '@/lib/sync/sync';
import { useSettings } from '@/state/settings';
import { cancelSync, useSyncEntry } from '@/state/sync';
import { spacing } from '@/theme';

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: accounts = [], isPending } = useAccounts();
  const account = accounts.find((item) => item.id === id);

  if (!account) {
    return (
      <Screen>
        {isPending ? null : (
          <EmptyState
            icon={{ ios: 'person.crop.circle.badge.questionmark', md: 'person_off' }}
            title="Account not found"
            message="It may have been removed."
          />
        )}
      </Screen>
    );
  }
  return <AccountDetails account={account} accounts={accounts} />;
}

function AccountDetails({ account, accounts }: { account: Account; accounts: Account[] }) {
  const queryClient = useQueryClient();
  const activeId = useSettings((s) => s.activeAccountId);
  const setSettings = useSettings((s) => s.set);
  const entry = useSyncEntry(account.id);
  const isActive = activeId ? activeId === account.id : accounts[0]?.id === account.id;
  const index = accounts.findIndex((item) => item.id === account.id);

  const count = useQuery({
    queryKey: [...queryKeys.games, 'count', account.id],
    queryFn: () => countGames(account.id),
  });

  const reachedStart = !!account.syncState.reachedStart;
  const olderHint = reachedStart
    ? 'Every game is imported'
    : account.platform === 'chesscom'
      ? 'Imports 3 more months'
      : 'Imports 200 more games';

  const move = async (delta: number) => {
    const ids = accounts.map((item) => item.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await reorderAccounts(ids);
    await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
  };

  const remove = async () => {
    const games = count.data ?? 0;
    const confirmed = await confirmAsync(
      `Remove ${account.username}?`,
      games
        ? `${pluralize(games, 'imported game')} and their reviews will be deleted from this device.`
        : 'The account is removed from this device.',
      { confirmLabel: 'Remove', destructive: true },
    );
    if (!confirmed) return;
    try {
      cancelSync(account.id);
      await afterAccountTasks(account.id, async () => {
        await deleteGamesOfAccount(account.id);
        await removeAccount(account.id);
      });
      if (account.platform === 'lichess') {
        const auth = await getLichessAuth();
        if (auth?.userId === account.username.toLowerCase()) await signOutOfLichess();
      }
      if (activeId === account.id) setSettings({ activeAccountId: undefined });
      router.back();
      invalidateGameData();
      showToast(`${account.username} removed`);
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  return (
    <ScrollScreen>
      <HeaderActions
        actions={[
          {
            key: 'profile',
            label: `Open on ${PLATFORM_LABELS[account.platform]}`,
            icon: { ios: 'safari', md: 'open_in_new' },
            inMenu: true,
            onPress: () => void WebBrowser.openBrowserAsync(profileUrl(account.platform, account.username)),
          },
          {
            key: 'up',
            label: 'Move up',
            icon: { ios: 'arrow.up', md: 'arrow_upward' },
            inMenu: true,
            disabled: index <= 0,
            onPress: () => void move(-1),
          },
          {
            key: 'down',
            label: 'Move down',
            icon: { ios: 'arrow.down', md: 'arrow_downward' },
            inMenu: true,
            disabled: index < 0 || index >= accounts.length - 1,
            onPress: () => void move(1),
          },
        ]}
      />

      <Card style={styles.profile}>
        <AccountAvatar account={account} size={76} />
        <View style={styles.nameRow}>
          <TitleBadge title={account.title} />
          <AppText variant="title" numberOfLines={1} style={styles.shrink}>
            {account.username}
          </AppText>
        </View>
        <AppText variant="subhead" tone="secondary">
          {PLATFORM_LABELS[account.platform]}
          {count.data !== undefined ? ` · ${pluralize(count.data, 'game')}` : ''}
        </AppText>
        {isActive ? (
          <View style={styles.activeRow}>
            <AppText variant="footnote" tone="accent" weight="700">
              Active account
            </AppText>
          </View>
        ) : (
          <Button
            title="Make active"
            variant="tinted"
            size="sm"
            onPress={() => {
              setSettings({ activeAccountId: account.id });
              showToast(`${account.username} is now active`, 'success');
            }}
            style={styles.activeButton}
          />
        )}
        <View style={styles.ratings}>
          <RatingTiles account={account} />
        </View>
      </Card>

      <ListSection title="Games">
        <ListRow
          icon={{ ios: 'list.bullet.rectangle', md: 'list_alt' }}
          title="Imported games"
          value={count.data !== undefined ? count.data.toLocaleString() : undefined}
          onPress={() => router.push({ pathname: '/games', params: { accountId: account.id } })}
        />
        <View style={styles.syncLine}>
          <SyncLine account={account} />
        </View>
        <ListRow
          icon={{ ios: 'clock.arrow.circlepath', md: 'history' }}
          title="Load older games"
          subtitle={olderHint}
          disabled={reachedStart || !!entry?.running}
          onPress={() => void syncWithFeedback(account, 'older')}
        />
      </ListSection>

      {account.platform === 'lichess' ? <LichessSignIn account={account} /> : null}

      <ListSection>
        <ListRow
          icon={{ ios: 'trash', md: 'delete' }}
          iconColor="#E5484D"
          title="Remove account"
          destructive
          onPress={() => void remove()}
        />
      </ListSection>
    </ScrollScreen>
  );
}

function LichessSignIn({ account }: { account: Account }) {
  const queryClient = useQueryClient();
  const auth = useQuery({ queryKey: queryKeys.lichessAuth, queryFn: getLichessAuth });
  const [busy, setBusy] = useState(false);
  const own = auth.data?.userId === account.username.toLowerCase();

  const signIn = async () => {
    setBusy(true);
    try {
      const result = await signInWithLichess();
      await queryClient.invalidateQueries({ queryKey: queryKeys.lichessAuth });
      showToast(`Signed in as ${result.username}`, 'success');
    } catch (error) {
      if (!(error instanceof SignInCancelledError)) showToast(errorMessage(error, 'Sign-in failed.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await signOutOfLichess();
      await queryClient.invalidateQueries({ queryKey: queryKeys.lichessAuth });
      showToast('Signed out of Lichess');
    } finally {
      setBusy(false);
    }
  };

  const spinner = busy ? <ActivityIndicator size="small" /> : undefined;

  return (
    <ListSection
      title="Lichess sign-in"
      footer="Optional. Signing in lets ViChess download your own games about three times faster. No permissions are requested, and you can sign out at any time."
    >
      {own ? (
        <>
          <ListRow
            icon={{ ios: 'checkmark.seal.fill', md: 'verified' }}
            iconColor="#30B45F"
            title="Signed in"
            subtitle={`As ${auth.data?.username}`}
          />
          <ListRow title="Sign out" destructive disabled={busy} right={spinner} onPress={() => void signOut()} />
        </>
      ) : (
        <>
          {auth.data ? (
            <ListRow
              icon={{ ios: 'person.crop.circle', md: 'account_circle' }}
              iconColor="#8E8E93"
              title={`Signed in as ${auth.data.username}`}
              subtitle={`Sign in as ${account.username} to speed up this account.`}
            />
          ) : null}
          <ListRow
            icon={{ ios: 'person.badge.key.fill', md: 'login' }}
            title={`Sign in as ${account.username}`}
            disabled={busy}
            right={spinner}
            onPress={() => void signIn()}
          />
        </>
      )}
    </ListSection>
  );
}

const styles = StyleSheet.create({
  profile: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.xl,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    maxWidth: '100%',
  },
  shrink: {
    flexShrink: 1,
  },
  activeRow: {
    marginTop: spacing.xs,
  },
  activeButton: {
    marginTop: spacing.sm,
  },
  ratings: {
    alignSelf: 'stretch',
  },
  syncLine: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
