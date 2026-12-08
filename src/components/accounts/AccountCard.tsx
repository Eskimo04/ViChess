import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { PLATFORM_LABELS, type Account } from '@/lib/db/accounts';
import { errorMessage, formatRelativeTime, listRatings, pluralize, SPEED_ICONS, SPEED_LABELS } from '@/lib/format';
import { cancelSync, runSync, useSyncEntry, type SyncMode } from '@/state/sync';
import { radius, spacing, useAppTheme } from '@/theme';
import { AccountAvatar, TitleBadge } from './AccountAvatar';

/** Starts a sync from a button and reports the outcome. */
export async function syncWithFeedback(account: Account, mode: SyncMode = 'new') {
  try {
    const added = await runSync(account.id, mode);
    if (added === null) return;
    if (added > 0) showToast(`${pluralize(added, 'game')} imported`, 'success');
    else showToast(mode === 'new' ? 'No new games' : 'No older games found');
  } catch (error) {
    showToast(errorMessage(error, 'Could not import games.'), 'error');
  }
}

/** Sync progress, last update time and a sync / cancel button. */
export function SyncLine({ account }: { account: Account }) {
  const { colors } = useAppTheme();
  const entry = useSyncEntry(account.id);

  if (entry?.running) {
    const what = entry.mode === 'older' ? 'older games' : 'new games';
    const detail = entry.label && entry.label !== 'Done' ? entry.label : `Looking for ${what}`;
    return (
      <View style={styles.syncRow}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
        <AppText variant="footnote" tone="secondary" style={styles.flex} numberOfLines={1}>
          {detail}
          {entry.added ? ` · ${entry.added} new` : ''}
        </AppText>
        <Button title="Cancel" variant="plain" size="sm" onPress={() => cancelSync(account.id)} />
      </View>
    );
  }

  if (entry?.error) {
    return (
      <View style={styles.syncRow}>
        <Icon ios="exclamationmark.triangle.fill" md="warning" size={15} color={colors.warning} />
        <AppText variant="footnote" tone="secondary" style={styles.flex} numberOfLines={2}>
          {errorMessage(entry.error)}
        </AppText>
        <Button title="Retry" variant="plain" size="sm" onPress={() => void syncWithFeedback(account)} />
      </View>
    );
  }

  return (
    <View style={styles.syncRow}>
      <Icon ios="checkmark.circle" md="check_circle" size={15} color={colors.textTertiary} />
      <AppText variant="footnote" tone="secondary" style={styles.flex} numberOfLines={1}>
        {account.lastSyncedAt ? `Updated ${formatRelativeTime(account.lastSyncedAt).toLowerCase()}` : 'Not synced yet'}
      </AppText>
      <Button
        title="Sync"
        variant="plain"
        size="sm"
        icon={{ ios: 'arrow.clockwise', md: 'sync' }}
        onPress={() => void syncWithFeedback(account)}
      />
    </View>
  );
}

/** The ratings of an account as small tiles. */
export function RatingTiles({ account }: { account: Account }) {
  const { colors } = useAppTheme();
  const ratings = listRatings(account.ratings);
  if (!ratings.length) return null;
  // Even rows: up to three per row, and 2 × 2 for four ratings.
  const columns = ratings.length === 4 ? 2 : 3;
  const rows: (typeof ratings)[] = [];
  for (let index = 0; index < ratings.length; index += columns) {
    rows.push(ratings.slice(index, index + columns));
  }
  return (
    <View style={styles.ratings}>
      {rows.map((row) => (
        <View key={row[0].speed} style={styles.ratingRow}>
          {row.map(({ speed, rating }) => (
            <View key={speed} style={[styles.rating, { backgroundColor: colors.surfaceAlt }]}>
              <View style={styles.ratingTop}>
                <Icon {...SPEED_ICONS[speed]} size={13} color={colors.accent} />
                <AppText variant="headline" style={styles.tabular}>
                  {rating}
                </AppText>
              </View>
              <AppText variant="caption" tone="secondary">
                {SPEED_LABELS[speed]}
              </AppText>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

interface Props {
  account: Account;
  gameCount?: number;
  onPress?: () => void;
}

/** Header card of the active account on the home screen. */
export function AccountCard({ account, gameCount, onPress }: Props) {
  return (
    <Card onPress={onPress} accessibilityLabel={`${account.username} on ${PLATFORM_LABELS[account.platform]}`}>
      <View style={styles.header}>
        <AccountAvatar account={account} size={52} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <TitleBadge title={account.title} />
            <AppText variant="title2" numberOfLines={1} style={styles.shrink}>
              {account.username}
            </AppText>
          </View>
          <AppText variant="footnote" tone="secondary">
            {PLATFORM_LABELS[account.platform]}
            {gameCount !== undefined ? ` · ${pluralize(gameCount, 'game')}` : ''}
          </AppText>
        </View>
      </View>
      <RatingTiles account={account} />
      <SyncLine account={account} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  ratings: {
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rating: {
    flex: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 1,
  },
  ratingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    minHeight: 34,
  },
});
