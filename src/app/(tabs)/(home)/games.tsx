import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { syncWithFeedback } from '@/components/accounts/AccountCard';
import { openGame, showGameActions } from '@/components/games/gameActions';
import { GameRow } from '@/components/games/GameRow';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { AppText } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { countMatchingGames, listGames, SPEEDS, type GameQuery, type Speed, type UserResult } from '@/lib/db/games';
import { pluralize, SPEED_LABELS } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { useSyncStore } from '@/state/sync';
import { radius, spacing, useAppTheme } from '@/theme';

const PAGE_SIZE = 40;
const NO_ACCOUNT = 'none';
const ALL = 'all';

const RESULTS: { value: UserResult; label: string }[] = [
  { value: 'win', label: 'Wins' },
  { value: 'loss', label: 'Losses' },
  { value: 'draw', label: 'Draws' },
];

export default function GamesScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ accountId?: string }>();
  const { data: accounts = [] } = useAccounts();

  const [accountFilter, setAccountFilter] = useState<string>(params.accountId ?? ALL);
  const [speed, setSpeed] = useState<Speed | undefined>();
  const [result, setResult] = useState<UserResult | undefined>();
  const [analyzedOnly, setAnalyzedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const query: GameQuery = {
    accountId: accountFilter !== ALL && accountFilter !== NO_ACCOUNT ? accountFilter : undefined,
    withoutAccount: accountFilter === NO_ACCOUNT,
    speed,
    result,
    analyzedOnly,
    search: deferredSearch,
  };

  const games = useInfiniteQuery({
    queryKey: [...queryKeys.games, 'library', query],
    queryFn: ({ pageParam }) => listGames({ ...query, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE),
  });
  const count = useQuery({
    queryKey: [...queryKeys.games, 'library-count', query],
    queryFn: () => countMatchingGames(query),
  });

  const syncingAny = useSyncStore((s) => Object.values(s.entries).some((entry) => entry?.running));
  const items = games.data?.pages.flat() ?? [];
  const filtered = !!(speed || result || analyzedOnly || deferredSearch.trim() || accountFilter !== ALL);
  const refreshAccounts = accountFilter === ALL ? accounts : accounts.filter((a) => a.id === accountFilter);

  const clearFilters = () => {
    setAccountFilter(ALL);
    setSpeed(undefined);
    setResult(undefined);
    setAnalyzedOnly(false);
    setSearch('');
  };

  const header = (
    <View style={styles.filters}>
      {Platform.OS === 'web' ? (
        <View style={[styles.search, { backgroundColor: colors.surfaceAlt }]}>
          <Icon ios="magnifyingglass" md="search" size={17} color={colors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search players, openings, events"
            placeholderTextColor={colors.textTertiary}
            style={[styles.searchInput, { color: colors.text }]}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      ) : null}
      <ChipRow>
        <Chip label="All games" selected={accountFilter === ALL} onPress={() => setAccountFilter(ALL)} />
        {accounts.map((account) => (
          <Chip
            key={account.id}
            label={account.username}
            selected={accountFilter === account.id}
            onPress={() => setAccountFilter(account.id)}
          />
        ))}
        <Chip
          label="Other games"
          selected={accountFilter === NO_ACCOUNT}
          onPress={() => setAccountFilter(NO_ACCOUNT)}
        />
      </ChipRow>
      <ChipRow>
        {SPEEDS.map((value) => (
          <Chip
            key={value}
            label={SPEED_LABELS[value]}
            selected={speed === value}
            onPress={() => setSpeed(speed === value ? undefined : value)}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: colors.separator }]} />
        {RESULTS.map((item) => (
          <Chip
            key={item.value}
            label={item.label}
            selected={result === item.value}
            onPress={() => setResult(result === item.value ? undefined : item.value)}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: colors.separator }]} />
        <Chip
          label="Reviewed"
          icon={{ ios: 'chart.xyaxis.line', md: 'monitoring' }}
          selected={analyzedOnly}
          onPress={() => setAnalyzedOnly(!analyzedOnly)}
        />
      </ChipRow>
      {count.data !== undefined && items.length ? (
        <AppText variant="footnote" tone="secondary" style={styles.count}>
          {pluralize(count.data, 'game')}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions:
            Platform.OS === 'web'
              ? undefined
              : {
                  placeholder: 'Players, openings, events',
                  onChangeText: (event) => setSearch(event.nativeEvent.text),
                  onCancelButtonPress: () => setSearch(''),
                  hideWhenScrolling: false,
                  autoCapitalize: 'none',
                },
        }}
      />
      <FlatList
        data={items}
        keyExtractor={(game) => game.id}
        style={{ backgroundColor: colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxxl }]}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <View
            style={[
              styles.item,
              { backgroundColor: colors.surface },
              index === 0 ? styles.first : null,
              index === items.length - 1 ? styles.last : null,
            ]}
          >
            <GameRow game={item} onPress={openGame} onLongPress={showGameActions} />
          </View>
        )}
        ItemSeparatorComponent={Separator}
        onEndReached={() => {
          if (games.hasNextPage && !games.isFetchingNextPage) void games.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          games.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.textSecondary} /> : undefined
        }
        ListEmptyComponent={
          games.isPending ? (
            <ActivityIndicator style={styles.footer} color={colors.textSecondary} />
          ) : filtered ? (
            <EmptyState
              icon={{ ios: 'line.3.horizontal.decrease.circle', md: 'filter_alt_off' }}
              title="No matching games"
              message="Try other filters or another search."
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          ) : (
            <EmptyState
              icon={{ ios: 'tray', md: 'inbox' }}
              title="No games yet"
              message="Link a Chess.com or Lichess account, or paste a PGN to review it."
              actionLabel="Link an account"
              onAction={() => router.push('/link-account')}
            />
          )
        }
        refreshControl={
          refreshAccounts.length ? (
            <RefreshControl
              refreshing={syncingAny}
              onRefresh={() => refreshAccounts.forEach((account) => void syncWithFeedback(account))}
              tintColor={colors.textSecondary}
            />
          ) : undefined
        }
      />
    </>
  );
}

function Separator() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.item, { backgroundColor: colors.surface }]}>
      <View style={[styles.separator, { backgroundColor: colors.separator }]} />
    </View>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
      style={styles.chipScroll}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  filters: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: '100%',
    outlineWidth: 0,
  },
  chipScroll: {
    marginHorizontal: -spacing.lg,
  },
  chipRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    marginHorizontal: 2,
  },
  count: {
    marginTop: spacing.xs,
    marginLeft: spacing.xs,
  },
  item: {
    overflow: 'hidden',
  },
  first: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  last: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 58,
  },
  footer: {
    marginVertical: spacing.xl,
  },
});
