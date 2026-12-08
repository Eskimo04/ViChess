import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ScoreBar, Sparkline } from '@/components/insights/Charts';
import { showActionSheet } from '@/components/ui/ActionSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { ListRow, ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { useActiveAccount } from '@/hooks/useAccounts';
import { PLATFORM_LABELS } from '@/lib/db/accounts';
import { SPEEDS, type Speed } from '@/lib/db/games';
import { formatAccuracy, pluralize, SPEED_LABELS } from '@/lib/format';
import {
  getAccuracyHistory,
  getOpeningMistakes,
  getOpeningStats,
  getOverview,
  getPrepReports,
  getRatingHistory,
  scoreOf,
  type InsightFilter,
  type OpeningFamilyStat,
  type Overview,
  type PrepReport,
  type ResultStats,
} from '@/lib/insights/insights';
import { queryKeys } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';
import { keyToFen } from '@/lib/trainer/repertoire';
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS, radius, spacing, useAppTheme } from '@/theme';

const DAY = 24 * 60 * 60 * 1000;
type Period = '90' | '365' | 'all';
const PERIODS: { value: Period; label: string }[] = [
  { value: '90', label: '3 months' },
  { value: '365', label: '1 year' },
  { value: 'all', label: 'All time' },
];
const SIDES = [
  { value: 'w' as const, label: 'As White' },
  { value: 'b' as const, label: 'As Black' },
];

const percent = (stats: ResultStats) => `${Math.round(scoreOf(stats) * 100)}%`;

/** "5." for White's 5th move, "5…" for Black's, from a ply count. */
const moveLabel = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`;

export default function InsightsScreen() {
  const { colors } = useAppTheme();
  const { account, accounts, loading } = useActiveAccount();
  const setSettings = useSettings((s) => s.set);
  const [now] = useState(() => Date.now());
  const [allAccounts, setAllAccounts] = useState(false);
  const [period, setPeriod] = useState<Period>('365');
  const [speeds, setSpeeds] = useState<Speed[]>([]);
  const [side, setSide] = useState<'w' | 'b'>('w');
  const [openFamily, setOpenFamily] = useState<string | null>(null);

  const accountIds = allAccounts ? accounts.map((item) => item.id) : account ? [account.id] : [];
  const filter: InsightFilter = {
    accountIds,
    speeds: speeds.length ? speeds : undefined,
    since: period === 'all' ? undefined : now - Number(period) * DAY,
  };
  const key = JSON.stringify(filter);
  const enabled = accountIds.length > 0;

  const overview = useQuery({
    queryKey: [...queryKeys.insights, 'overview', key],
    queryFn: () => getOverview(filter),
    enabled,
  });
  const openings = useQuery({
    queryKey: [...queryKeys.insights, 'openings', key],
    queryFn: () => getOpeningStats(filter),
    enabled,
  });
  const prep = useQuery({
    queryKey: [...queryKeys.insights, 'prep', key],
    queryFn: () => getPrepReports(filter),
    enabled,
  });
  const mistakes = useQuery({
    queryKey: [...queryKeys.insights, 'mistakes', key],
    queryFn: () => getOpeningMistakes(filter),
    enabled,
  });
  const accuracy = useQuery({
    queryKey: [...queryKeys.insights, 'accuracy', key],
    queryFn: () => getAccuracyHistory(filter),
    enabled,
  });

  // Rating trend: one account, in the speed it plays most.
  const mainSpeed = (Object.entries(overview.data?.bySpeed ?? {}) as [Speed, ResultStats][])
    .filter(([speed]) => speed !== 'unknown' && (!speeds.length || speeds.includes(speed)))
    .sort((a, b) => b[1].games - a[1].games)[0]?.[0];
  const ratingAccount = accountIds.length === 1 ? accountIds[0] : undefined;
  const rating = useQuery({
    queryKey: [...queryKeys.insights, 'rating', ratingAccount, mainSpeed],
    queryFn: () => getRatingHistory(ratingAccount ?? '', mainSpeed ?? 'blitz'),
    enabled: !!ratingAccount && !!mainSpeed,
  });

  if (!loading && !accounts.length) {
    return (
      <ScrollScreen>
        <EmptyState
          icon={{ ios: 'chart.pie.fill', md: 'insights' }}
          title="Link an account"
          message="Insights come from your imported Chess.com and Lichess games."
          actionLabel="Link an account"
          onAction={() => router.push('/link-account')}
        />
      </ScrollScreen>
    );
  }

  const chooseAccounts = () =>
    showActionSheet({
      title: 'Games from',
      options: [
        ...accounts.map((item) => ({
          key: item.id,
          label: `${item.username} · ${PLATFORM_LABELS[item.platform]}`,
        })),
        ...(accounts.length > 1 ? [{ key: 'all', label: 'All accounts' }] : []),
      ],
      onSelect: (choice) => {
        if (choice === 'all') setAllAccounts(true);
        else {
          setAllAccounts(false);
          setSettings({ activeAccountId: choice });
        }
      },
    });

  const toggleSpeed = (speed: Speed) =>
    setSpeeds((list) => (list.includes(speed) ? list.filter((item) => item !== speed) : [...list, speed]));

  const data = overview.data;
  const families = (openings.data ?? []).filter((family) => family.color === side).slice(0, 10);

  return (
    <ScrollScreen>
      <View style={styles.filters}>
        <Tap
          onPress={chooseAccounts}
          accessibilityRole="button"
          style={[styles.accountButton, { backgroundColor: colors.surface }]}
        >
          <Icon ios="person.crop.circle" md="account_circle" size={18} color={colors.accent} />
          <AppText variant="subhead" weight="600" numberOfLines={1} style={styles.flex}>
            {allAccounts ? 'All accounts' : (account?.username ?? '…')}
          </AppText>
          <Icon ios="chevron.up.chevron.down" md="unfold_more" size={14} color={colors.textTertiary} />
        </Tap>
        <Segmented options={PERIODS} value={period} onChange={setPeriod} size="sm" />
        <View style={styles.chips}>
          {SPEEDS.map((speed) => (
            <Chip key={speed} label={SPEED_LABELS[speed]} selected={speeds.includes(speed)} onPress={() => toggleSpeed(speed)} />
          ))}
        </View>
      </View>

      {!data ? (
        <View style={styles.loading}>
          <ActivityIndicator />
        </View>
      ) : !data.total.games ? (
        <EmptyState
          icon={{ ios: 'calendar.badge.exclamationmark', md: 'event_busy' }}
          title="No games here"
          message="No imported game matches these filters. Try a longer period or pull to refresh on the Home tab."
        />
      ) : (
        <>
          <OverviewCard overview={data} />

          {rating.data && rating.data.length > 1 && mainSpeed ? (
            <Card style={styles.gap}>
              <AppText variant="headline">{`${SPEED_LABELS[mainSpeed]} rating`}</AppText>
              <Sparkline points={rating.data} />
            </Card>
          ) : null}
          {accuracy.data && accuracy.data.length > 1 ? (
            <Card style={styles.gap}>
              <AppText variant="headline">Accuracy in reviewed games</AppText>
              <Sparkline points={accuracy.data} format={(value) => `${value.toFixed(1)}%`} />
            </Card>
          ) : null}

          <View style={styles.gap}>
            <View style={styles.sectionHeader}>
              <AppText variant="title2" style={styles.flex}>
                Your openings
              </AppText>
            </View>
            <Segmented options={SIDES} value={side} onChange={setSide} size="sm" />
          </View>
          {families.length ? (
            <ListSection>
              {families.map((family) => (
                <FamilyRow
                  key={`${family.color}|${family.name}`}
                  family={family}
                  open={openFamily === `${family.color}|${family.name}`}
                  onToggle={() =>
                    setOpenFamily((value) =>
                      value === `${family.color}|${family.name}` ? null : `${family.color}|${family.name}`,
                    )
                  }
                />
              ))}
            </ListSection>
          ) : (
            <AppText variant="footnote" tone="secondary" style={styles.note}>
              {openings.isPending ? 'Loading…' : `No games as ${side === 'w' ? 'White' : 'Black'} with these filters.`}
            </AppText>
          )}

          <PrepSection reports={prep.data} loading={prep.isPending} />

          {mistakes.data?.length ? (
            <ListSection
              title="Repeated opening mistakes"
              footer="From your reviewed games: moves in the first 12 moves the engine marked as inaccuracies or worse."
            >
              {mistakes.data.slice(0, 8).map((mistake) => (
                <ListRow
                  key={`${mistake.fen}|${mistake.played.uci}`}
                  title={`${moveLabel(mistake.ply)} ${mistake.played.san}`}
                  subtitle={[
                    `${CLASSIFICATION_LABELS[mistake.classification]} · ${pluralize(mistake.count, 'game')}`,
                    mistake.best ? `best was ${mistake.best.san}` : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  left={
                    <View
                      style={[styles.dot, { backgroundColor: CLASSIFICATION_COLORS[mistake.classification] }]}
                    />
                  }
                  onPress={() => router.push({ pathname: '/analysis', params: { fen: keyToFen(mistake.fen) } })}
                />
              ))}
            </ListSection>
          ) : null}
        </>
      )}
    </ScrollScreen>
  );
}


function OverviewCard({ overview }: { overview: Overview }) {
  const { colors } = useAppTheme();
  const { total } = overview;
  return (
    <Card style={styles.gap}>
      <View style={styles.overviewTop}>
        <View style={styles.flex}>
          <AppText variant="largeTitle">{percent(total)}</AppText>
          <AppText variant="footnote" tone="secondary">
            {`score in ${pluralize(total.games, 'game')}`}
          </AppText>
        </View>
        {overview.averageAccuracy !== undefined ? (
          <View style={styles.accuracy}>
            <AppText variant="title2">{`${formatAccuracy(overview.averageAccuracy)}%`}</AppText>
            <AppText variant="caption" tone="secondary">
              {`accuracy · ${overview.analyzed} reviewed`}
            </AppText>
          </View>
        ) : null}
      </View>
      <ScoreBar stats={total} height={10} />
      <AppText variant="caption" tone="secondary">
        {`${total.wins} won · ${total.draws} drawn · ${total.losses} lost`}
      </AppText>
      <View style={styles.sides}>
        {(['white', 'black'] as const).map((color) => {
          const stats = overview[color];
          return (
            <View key={color} style={[styles.side, { backgroundColor: colors.surfaceAlt }]}>
              <AppText variant="caption" tone="secondary">
                {color === 'white' ? 'As White' : 'As Black'}
              </AppText>
              <AppText variant="headline">{stats.games ? percent(stats) : '–'}</AppText>
              <AppText variant="caption" tone="tertiary">
                {pluralize(stats.games, 'game')}
              </AppText>
            </View>
          );
        })}
      </View>
      {overview.recent.length ? (
        <View style={styles.form}>
          <AppText variant="caption" tone="secondary">
            Recent form
          </AppText>
          <View style={styles.formDots}>
            {[...overview.recent].reverse().map((result, index) => (
              <View
                key={index}
                style={[
                  styles.formDot,
                  {
                    backgroundColor:
                      result === 'win' ? colors.success : result === 'loss' ? colors.danger : colors.textTertiary,
                  },
                ]}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function FamilyRow({ family, open, onToggle }: { family: OpeningFamilyStat; open: boolean; onToggle: () => void }) {
  const { colors } = useAppTheme();
  return (
    <View>
      <Tap onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.family}>
        <View style={styles.familyTop}>
          <AppText variant="body" weight="600" numberOfLines={1} style={styles.flex}>
            {family.name}
          </AppText>
          <AppText variant="subhead" weight="700">
            {percent(family)}
          </AppText>
        </View>
        <ScoreBar stats={family} />
        <AppText variant="caption" tone="secondary">
          {[
            pluralize(family.games, 'game'),
            `${family.wins}/${family.draws}/${family.losses}`,
            family.accuracy !== undefined ? `${formatAccuracy(family.accuracy)}% accuracy` : undefined,
            family.variations.length > 1 ? pluralize(family.variations.length, 'line') : undefined,
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      </Tap>
      {open && family.variations.length > 1 ? (
        <View style={[styles.variations, { borderTopColor: colors.separator }]}>
          {family.variations.slice(0, 8).map((variation) => (
            <View key={variation.name} style={styles.variation}>
              <AppText variant="footnote" numberOfLines={1} style={styles.flex}>
                {variation.name.includes(':') ? variation.name.split(':').slice(1).join(':').trim() : variation.name}
              </AppText>
              <AppText variant="footnote" tone="secondary">
                {`${variation.games} · ${percent(variation)}`}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PrepSection({ reports, loading }: { reports?: PrepReport[]; loading: boolean }) {
  if (loading) return null;
  if (!reports?.length) {
    return (
      <Card style={styles.gap}>
        <AppText variant="headline">Check your preparation</AppText>
        <AppText variant="footnote" tone="secondary">
          Build a repertoire and ViChess shows where your games leave it, and which opponent moves you have not
          prepared yet.
        </AppText>
        <Button title="Go to Openings" variant="tinted" size="sm" onPress={() => router.back()} />
      </Card>
    );
  }
  return (
    <>
      {reports.map((report) => {
        const color = report.color === 'w' ? 'White' : 'Black';
        const followed = report.gamesChecked
          ? Math.round((report.followed.games / report.gamesChecked) * 100)
          : 0;
        const openRep = (fen: string, repertoireIds: string[]) => {
          const id = repertoireIds[0] ?? report.repertoireIds[0];
          if (id) router.push({ pathname: '/repertoire/[id]', params: { id, fen } });
        };
        return (
          <View key={report.color} style={styles.gap}>
            <ListSection
              title={`Preparation as ${color}`}
              footer={`${pluralize(report.gamesChecked, 'game')} checked · on average ${(report.averageDepth / 2).toFixed(1)} moves in your repertoire · ${followed}% stayed in it to the end of your lines`}
            >
              <ListRow
                title="Stayed in your repertoire"
                value={report.followed.games ? `${report.followed.games} · ${percent(report.followed)}` : '0'}
              />
              <ListRow
                title="You left it"
                value={report.deviated.games ? `${report.deviated.games} · ${percent(report.deviated)}` : '0'}
              />
              <ListRow
                title="Opponent surprised you"
                value={report.surprised.games ? `${report.surprised.games} · ${percent(report.surprised)}` : '0'}
              />
            </ListSection>
            {report.deviations.length ? (
              <ListSection title={`Where you left your ${color} repertoire`}>
                {report.deviations.slice(0, 5).map((item) => (
                  <ListRow
                    key={`${item.fen}|${item.played.uci}`}
                    title={`${moveLabel(item.ply)} ${item.played.san} instead of ${item.expected.map((move) => move.san).join(' or ')}`}
                    subtitle={`${pluralize(item.stats.games, 'game')} · score ${percent(item.stats)}`}
                    onPress={() => openRep(item.fen, item.repertoireIds)}
                  />
                ))}
              </ListSection>
            ) : null}
            {report.gaps.length ? (
              <ListSection title="Unprepared opponent moves" footer="Tap one to add your answer to the repertoire.">
                {report.gaps.slice(0, 5).map((item) => (
                  <ListRow
                    key={`${item.fen}|${item.move.uci}`}
                    title={`${moveLabel(item.ply)} ${item.move.san}`}
                    subtitle={`${pluralize(item.stats.games, 'game')} · your score ${percent(item.stats)}`}
                    onPress={() => openRep(item.fen, item.repertoireIds)}
                  />
                ))}
              </ListSection>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  gap: {
    gap: spacing.sm,
  },
  filters: {
    gap: spacing.sm,
  },
  accountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  loading: {
    paddingVertical: spacing.xxxl,
  },
  overviewTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  accuracy: {
    alignItems: 'flex-end',
  },
  sides: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  side: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 2,
  },
  form: {
    gap: 6,
    marginTop: spacing.xs,
  },
  formDots: {
    flexDirection: 'row',
    gap: 4,
  },
  formDot: {
    flex: 1,
    maxWidth: 12,
    aspectRatio: 1,
    borderRadius: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  note: {
    paddingHorizontal: spacing.lg,
  },
  family: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 6,
  },
  familyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  variations: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: 6,
  },
  variation: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
});
