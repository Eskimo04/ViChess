import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { showActionSheet } from '@/components/ui/ActionSheet';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { useActiveAccount } from '@/hooks/useAccounts';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { LICHESS_RATINGS, LICHESS_SPEEDS, LichessAuthRequiredError } from '@/lib/api/lichess';
import { getLichessAuth } from '@/lib/auth/lichessAuth';
import { SignInCancelledError, signInWithLichess, signOutOfLichess } from '@/lib/auth/lichessOAuth';
import { positionKey } from '@/lib/chess';
import { PLATFORM_LABELS } from '@/lib/db/accounts';
import { countPersonalIndexed } from '@/lib/db/explorer';
import {
  ExplorerOfflineError,
  getExplorerData,
  resultShares,
  type ExplorerData,
  type ExplorerMoveStat,
  type ExplorerSource,
} from '@/lib/explorer/explorer';
import { errorMessage, formatCount } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

const SOURCES: { value: ExplorerSource; label: string }[] = [
  { value: 'masters', label: 'Masters' },
  { value: 'lichess', label: 'Lichess' },
  { value: 'personal', label: 'My games' },
];

const COLORS = [
  { value: 'w' as const, label: 'As White' },
  { value: 'b' as const, label: 'As Black' },
];

const SPEED_LABELS: Record<string, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  correspondence: 'Corresp.',
};

const WDL = {
  white: '#EDEDED',
  draw: '#A3A3A3',
  black: '#3A3A3A',
  onWhite: '#1F1F1F',
  onDraw: '#1F1F1F',
  onBlack: '#F2F2F2',
};

const COLLAPSED_ROWS = 8;

interface Props {
  fen: string;
  /** Plays a move from the list on the board. */
  onPlayMove: (uci: string) => void;
  /** UCI moves of the user's repertoire in this position, marked in the list. */
  repertoireMoves?: ReadonlySet<string>;
  /** Color the user played, for "My games". */
  personalColor: 'w' | 'b';
  /** Lets the user switch that color; without it the color is fixed. */
  onPersonalColorChange?: (color: 'w' | 'b') => void;
}

/** Opening explorer: move statistics from masters, Lichess or the user's own games. */
export function ExplorerPanel({ fen, onPlayMove, repertoireMoves, personalColor, onPersonalColorChange }: Props) {
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const source = useSettings((s) => s.explorerSource);
  const speeds = useSettings((s) => s.explorerSpeeds);
  const ratings = useSettings((s) => s.explorerRatings);
  const setSettings = useSettings((s) => s.set);
  const { account, accounts, loading: accountsLoading } = useActiveAccount();
  const [showFilters, setShowFilters] = useState(false);
  /** Position whose full move list is shown. */
  const [expandedFen, setExpandedFen] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Stepping quickly through moves only fetches the position you stop at.
  const queryFen = useDebouncedValue(fen, 220);
  const accountIds = account ? [account.id] : [];
  const filterKey =
    source === 'lichess'
      ? `${[...speeds].sort().join(',')}|${[...ratings].sort((a, b) => a - b).join(',')}`
      : source === 'personal'
        ? `${accountIds.join(',')}|${personalColor}`
        : '';

  const query = useQuery({
    queryKey: [...queryKeys.explorer, source, positionKey(queryFen), filterKey],
    queryFn: () =>
      getExplorerData(queryFen, source, { speeds, ratings, accountIds, color: personalColor }),
    enabled: source !== 'personal' || accountIds.length > 0,
    placeholderData: keepPreviousData,
    staleTime: source === 'personal' ? 30_000 : 10 * 60_000,
    retry: (count, error) =>
      count < 1 && !(error instanceof LichessAuthRequiredError) && !(error instanceof ExplorerOfflineError),
  });

  const indexed = useQuery({
    queryKey: [...queryKeys.explorer, 'indexed', accountIds.join(',')],
    queryFn: () => countPersonalIndexed(accountIds),
    enabled: source === 'personal' && accountIds.length > 0,
  });

  const lichessAuth = useQuery({
    queryKey: queryKeys.lichessAuth,
    queryFn: getLichessAuth,
    enabled: source === 'lichess',
  });

  const signOut = async () => {
    await signOutOfLichess();
    await queryClient.invalidateQueries({ queryKey: queryKeys.lichessAuth });
    showToast('Signed out of Lichess');
  };

  const current = queryFen === fen && !query.isPlaceholderData;
  const expanded = expandedFen === positionKey(fen);
  const data = query.data;

  const signIn = async () => {
    setSigningIn(true);
    try {
      const auth = await signInWithLichess();
      await queryClient.invalidateQueries({ queryKey: queryKeys.lichessAuth });
      showToast(`Signed in as ${auth.username}`, 'success');
      await query.refetch();
    } catch (error) {
      if (!(error instanceof SignInCancelledError)) showToast(errorMessage(error, 'Sign-in failed.'), 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const toggleSpeed = (speed: string) => {
    const next = speeds.includes(speed) ? speeds.filter((s) => s !== speed) : [...speeds, speed];
    if (next.length) setSettings({ explorerSpeeds: next });
  };
  const toggleRating = (rating: number) => {
    const next = ratings.includes(rating) ? ratings.filter((r) => r !== rating) : [...ratings, rating];
    if (next.length) setSettings({ explorerRatings: next.sort((a, b) => a - b) });
  };

  const switchAccount = () => {
    const others = accounts.filter((item) => item.id !== account?.id);
    showActionSheet({
      title: account ? `Showing the games of ${account.username}` : undefined,
      options: others.map((item) => ({
        key: item.id,
        label: `${item.username} · ${PLATFORM_LABELS[item.platform]}`,
        icon: { ios: 'person.crop.circle', md: 'account_circle' },
      })),
      onSelect: (id) => setSettings({ activeAccountId: id }),
    });
  };

  // ---- body ----------------------------------------------------------------------------

  let body: ReactNode;
  if (source === 'personal' && !account) {
    body = accountsLoading ? (
      <Loading />
    ) : (
      <Message
        icon={{ ios: 'person.crop.circle.badge.plus', md: 'person_add' }}
        title="Link your account"
        text="Your personal explorer is built from your Chess.com and Lichess games, and works offline."
        actionLabel="Link an account"
        onAction={() => router.push('/link-account')}
      />
    );
  } else if (query.error && !data) {
    const error = query.error;
    if (error instanceof LichessAuthRequiredError) {
      body = (
        <Message
          icon={{ ios: 'person.badge.key.fill', md: 'login' }}
          title="Sign in to use the Lichess database"
          text="Lichess asks for a sign-in to search its games. No permissions are requested, and you can sign out from the filters here."
          actionLabel="Sign in with Lichess"
          busy={signingIn}
          onAction={() => void signIn()}
        />
      );
    } else {
      const offline = error instanceof ExplorerOfflineError;
      body = (
        <Message
          icon={offline ? { ios: 'wifi.slash', md: 'wifi_off' } : { ios: 'exclamationmark.triangle', md: 'warning' }}
          title={offline ? "You're offline" : 'The explorer is not available'}
          text={
            offline
              ? 'Masters and Lichess statistics need a connection the first time a position is opened. "My games" works offline.'
              : errorMessage(error)
          }
          actionLabel="Try again"
          busy={query.isFetching}
          onAction={() => void query.refetch()}
          secondaryLabel={offline && source !== 'personal' ? 'Use my games' : undefined}
          onSecondary={() => setSettings({ explorerSource: 'personal' })}
        />
      );
    }
  } else if (!data) {
    body = <Loading />;
  } else if (!data.total || !data.moves.length) {
    const noneIndexed = source === 'personal' && indexed.data === 0;
    body = (
      <Message
        icon={{ ios: 'book.closed', md: 'menu_book' }}
        title={noneIndexed ? 'No games yet' : 'No games from here'}
        text={
          noneIndexed
            ? 'Your games are added to the explorer as they are imported. Pull to refresh on the Home tab to import them.'
            : source === 'masters'
              ? 'No master game reached this position.'
              : source === 'lichess'
                ? 'No Lichess game with these filters reached this position.'
                : `None of your games as ${personalColor === 'w' ? 'White' : 'Black'} reached this position.`
        }
      />
    );
  } else {
    body = (
      <MoveTable
        data={data}
        dimmed={!current}
        expanded={expanded}
        onExpand={() => setExpandedFen(positionKey(fen))}
        repertoireMoves={repertoireMoves}
        onPlayMove={current ? onPlayMove : undefined}
      />
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Segmented
        options={SOURCES}
        value={source}
        onChange={(explorerSource) => setSettings({ explorerSource })}
        size="sm"
      />

      {source === 'lichess' ? (
        <View style={styles.filters}>
          <Tap
            onPress={() => setShowFilters((value) => !value)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showFilters }}
            style={styles.filterToggle}
          >
            <Icon ios="line.3.horizontal.decrease.circle" md="filter_list" size={16} color={colors.accent} />
            <AppText variant="footnote" tone="secondary" numberOfLines={1} style={styles.flex}>
              {filterSummary(speeds, ratings)}
            </AppText>
            <Icon
              ios={showFilters ? 'chevron.up' : 'chevron.down'}
              md={showFilters ? 'expand_less' : 'expand_more'}
              size={14}
              color={colors.textTertiary}
            />
          </Tap>
          {showFilters ? (
            <>
              <View style={styles.chips}>
                {LICHESS_SPEEDS.map((speed) => (
                  <Chip
                    key={speed}
                    label={SPEED_LABELS[speed] ?? speed}
                    selected={speeds.includes(speed)}
                    onPress={() => toggleSpeed(speed)}
                  />
                ))}
              </View>
              <View style={styles.chips}>
                {LICHESS_RATINGS.map((rating) => (
                  <Chip
                    key={rating}
                    label={rating === 2500 ? '2500+' : String(rating)}
                    selected={ratings.includes(rating)}
                    onPress={() => toggleRating(rating)}
                  />
                ))}
              </View>
              {lichessAuth.data ? (
                <View style={styles.authRow}>
                  <AppText variant="footnote" tone="secondary" numberOfLines={1} style={styles.flex}>
                    {`Signed in to Lichess as ${lichessAuth.data.username}`}
                  </AppText>
                  <Button title="Sign out" variant="plain" size="sm" onPress={() => void signOut()} />
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      {source === 'personal' && account ? (
        <View style={styles.personalRow}>
          {onPersonalColorChange ? (
            <Segmented
              options={COLORS}
              value={personalColor}
              onChange={onPersonalColorChange}
              size="sm"
              style={styles.flex}
            />
          ) : (
            <AppText variant="footnote" tone="secondary" style={styles.flex}>
              Your games as {personalColor === 'w' ? 'White' : 'Black'}
            </AppText>
          )}
          <Tap
            onPress={accounts.length > 1 ? switchAccount : undefined}
            disabled={accounts.length < 2}
            accessibilityRole="button"
            accessibilityLabel={`Account: ${account.username}`}
            style={[styles.accountChip, { backgroundColor: colors.surfaceAlt }]}
          >
            <AppText variant="caption" numberOfLines={1} style={styles.accountName}>
              {account.username}
            </AppText>
            {accounts.length > 1 ? (
              <Icon ios="chevron.down" md="expand_more" size={12} color={colors.textSecondary} />
            ) : null}
          </Tap>
        </View>
      ) : null}

      {body}

      {data?.stale && current ? (
        <View style={styles.note}>
          <Icon ios="icloud.slash" md="cloud_off" size={13} color={colors.textTertiary} />
          <AppText variant="caption" tone="tertiary">
            Saved copy · may be out of date
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const filterSummary = (speeds: string[], ratings: number[]) => {
  const speedText = LICHESS_SPEEDS.filter((speed) => speeds.includes(speed))
    .map((speed) => SPEED_LABELS[speed] ?? speed)
    .join(', ');
  return [speedText, ratingRange(ratings)].filter(Boolean).join(' · ');
};

/** Lichess rating groups start at each value and end where the next one starts. */
const ratingRange = (ratings: number[]) => {
  const groups: readonly number[] = LICHESS_RATINGS;
  const sorted = [...ratings].sort((a, b) => a - b);
  if (!sorted.length) return '';
  if (sorted.length === groups.length) return 'all ratings';
  const index = groups.indexOf(sorted[sorted.length - 1]);
  const next = index >= 0 ? groups[index + 1] : undefined;
  return next ? `${sorted[0]}–${next - 1}` : `${sorted[0]}+`;
};

function MoveTable({
  data,
  dimmed,
  expanded,
  onExpand,
  repertoireMoves,
  onPlayMove,
}: {
  data: ExplorerData;
  dimmed: boolean;
  expanded: boolean;
  onExpand: () => void;
  repertoireMoves?: ReadonlySet<string>;
  onPlayMove?: (uci: string) => void;
}) {
  const { colors } = useAppTheme();
  const rows = expanded ? data.moves : data.moves.slice(0, COLLAPSED_ROWS);
  const hidden = data.moves.length - rows.length;
  return (
    <View style={dimmed ? styles.dimmed : null}>
      <View style={styles.tableHeader}>
        <AppText variant="caption" tone="tertiary" style={styles.sanColumn}>
          Move
        </AppText>
        <AppText variant="caption" tone="tertiary" style={styles.shareColumn}>
          Played
        </AppText>
        <AppText variant="caption" tone="tertiary" style={styles.flex}>
          {`${formatCount(data.total)} ${data.total === 1 ? 'game' : 'games'}`}
        </AppText>
      </View>
      {rows.map((move) => (
        <MoveRow
          key={move.uci}
          move={move}
          total={data.total}
          inRepertoire={!!repertoireMoves?.has(move.uci)}
          onPress={onPlayMove ? () => onPlayMove(move.uci) : undefined}
        />
      ))}
      {hidden > 0 ? (
        <Tap onPress={onExpand} accessibilityRole="button" style={styles.more}>
          <AppText variant="footnote" tone="accent" weight="600">
            {`Show ${hidden} more ${hidden === 1 ? 'move' : 'moves'}`}
          </AppText>
        </Tap>
      ) : null}
      <View style={[styles.totalRow, { borderTopColor: colors.separator }]}>
        <AppText variant="caption" tone="secondary" weight="700" style={styles.sanColumn}>
          Σ
        </AppText>
        <View style={styles.shareColumn} />
        <ResultBar stats={data} />
      </View>
    </View>
  );
}

function MoveRow({
  move,
  total,
  inRepertoire,
  onPress,
}: {
  move: ExplorerMoveStat;
  total: number;
  inRepertoire: boolean;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const share = total ? Math.round((move.total / total) * 100) : 0;
  const shares = resultShares(move);
  return (
    <Tap
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${move.san}${inRepertoire ? ', in your repertoire' : ''}: ${move.total} games, White wins ${shares.white}%, draws ${shares.draws}%, Black wins ${shares.black}%`}
      style={[styles.row, inRepertoire ? { backgroundColor: colors.accentSoft } : null]}
    >
      <View style={styles.sanColumn}>
        <AppText variant="subhead" weight="700" color={inRepertoire ? colors.accent : colors.text} numberOfLines={1}>
          {move.san}
        </AppText>
        {inRepertoire ? <Icon ios="bookmark.fill" md="bookmark" size={11} color={colors.accent} /> : null}
      </View>
      <View style={styles.shareColumn}>
        <AppText variant="footnote" weight="600">
          {share < 1 && move.total ? '<1%' : `${share}%`}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {formatCount(move.total)}
        </AppText>
      </View>
      <ResultBar stats={move} />
    </Tap>
  );
}

/** White wins / draws / Black wins, as a bar. */
export function ResultBar({ stats }: { stats: { white: number; draws: number; black: number } }) {
  const { colors } = useAppTheme();
  const shares = resultShares(stats);
  const parts = [
    { key: 'white', value: shares.white, background: WDL.white, color: WDL.onWhite },
    { key: 'draws', value: shares.draws, background: WDL.draw, color: WDL.onDraw },
    { key: 'black', value: shares.black, background: WDL.black, color: WDL.onBlack },
  ].filter((part) => part.value > 0);
  return (
    <View style={[styles.bar, { borderColor: colors.separator }]}>
      {parts.map((part) => (
        <View key={part.key} style={[styles.barPart, { flex: part.value, backgroundColor: part.background }]}>
          {part.value >= 14 ? (
            <AppText variant="caption" color={part.color} numberOfLines={1} style={styles.barText}>
              {`${part.value}%`}
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function Loading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator />
    </View>
  );
}

function Message({
  icon,
  title,
  text,
  actionLabel,
  onAction,
  busy,
  secondaryLabel,
  onSecondary,
}: {
  icon: IconName;
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  busy?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.message}>
      <Icon ios={icon.ios} md={icon.md} size={24} color={colors.textSecondary} />
      <AppText variant="subhead" weight="700" align="center">
        {title}
      </AppText>
      <AppText variant="footnote" tone="secondary" align="center">
        {text}
      </AppText>
      {actionLabel && onAction ? (
        <View style={styles.messageActions}>
          <Button title={actionLabel} size="sm" variant="tinted" loading={busy} onPress={onAction} />
          {secondaryLabel && onSecondary ? (
            <Button title={secondaryLabel} size="sm" variant="gray" onPress={onSecondary} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  filters: {
    gap: spacing.sm,
  },
  filterToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  authRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  personalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  accountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    maxWidth: 150,
  },
  accountName: {
    flexShrink: 1,
  },
  dimmed: {
    opacity: 0.5,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
  },
  sanColumn: {
    width: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  shareColumn: {
    width: 46,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 36,
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bar: {
    flex: 1,
    height: 20,
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  barPart: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  barText: {
    fontSize: 11,
    fontWeight: '600',
  },
  more: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  loading: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  messageActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
