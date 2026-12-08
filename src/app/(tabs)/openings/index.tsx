import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { refreshTrainer, showRepertoireActions } from '@/components/trainer/repertoireActions';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ListRow, ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { createRepertoire, getDrillStats, listRepertoires, type RepertoireSummary } from '@/lib/db/repertoires';
import { errorMessage, pluralize } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { radius, spacing, useAppTheme } from '@/theme';

const COLORS = [
  { value: 'w' as const, label: 'White' },
  { value: 'b' as const, label: 'Black' },
];

export default function OpeningsScreen() {
  const repertoires = useQuery({ queryKey: queryKeys.repertoires, queryFn: listRepertoires });
  const stats = useQuery({ queryKey: queryKeys.drillStats, queryFn: getDrillStats });
  const [creating, setCreating] = useState(false);

  const list = repertoires.data ?? [];
  const due = list.reduce((sum, rep) => sum + rep.due, 0);
  const fresh = list.reduce((sum, rep) => sum + rep.newCards, 0);
  const cards = list.reduce((sum, rep) => sum + rep.cards, 0);

  return (
    <ScrollScreen>
      <DrillCard
        hasRepertoire={list.length > 0}
        cards={cards}
        due={due}
        fresh={fresh}
        streak={stats.data?.streakDays ?? 0}
        reviewedToday={stats.data?.reviewedToday ?? 0}
        onStart={() =>
          due + fresh ? router.push('/drill') : router.push({ pathname: '/drill', params: { mode: 'practice' } })
        }
        onCreate={() => setCreating(true)}
      />

      <ListSection title="Repertoires">
        {list.map((rep) => (
          <RepertoireRow key={rep.id} rep={rep} />
        ))}
        {creating ? (
          <NewRepertoireForm
            key="form"
            onDone={(id) => {
              setCreating(false);
              if (id) router.push({ pathname: '/repertoire/[id]', params: { id } });
            }}
          />
        ) : (
          <ListRow
            key="new"
            title="New repertoire"
            icon={{ ios: 'plus', md: 'add' }}
            onPress={() => setCreating(true)}
            chevron={false}
          />
        )}
      </ListSection>

      <ListSection title="Tools">
        <ListRow
          title="Opening explorer"
          subtitle="Masters, Lichess players or your own games"
          icon={{ ios: 'book.pages', md: 'explore' }}
          iconColor="#2E8B57"
          onPress={() => router.push('/explorer')}
        />
        <ListRow
          title="Insights"
          subtitle="Your results by opening and where you leave your preparation"
          icon={{ ios: 'chart.pie.fill', md: 'insights' }}
          iconColor="#8E5BD8"
          onPress={() => router.push('/openings/insights')}
        />
      </ListSection>
    </ScrollScreen>
  );
}

function DrillCard({
  hasRepertoire,
  cards,
  due,
  fresh,
  streak,
  reviewedToday,
  onStart,
  onCreate,
}: {
  hasRepertoire: boolean;
  cards: number;
  due: number;
  fresh: number;
  streak: number;
  reviewedToday: number;
  onStart: () => void;
  onCreate: () => void;
}) {
  const { colors } = useAppTheme();
  if (!hasRepertoire) {
    return (
      <Card style={styles.drill}>
        <View style={[styles.drillIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon ios="rectangle.stack.fill" md="style" size={22} color={colors.accent} />
        </View>
        <AppText variant="title2">Train your openings</AppText>
        <AppText variant="callout" tone="secondary">
          Build a repertoire of the lines you play, then drill them a few minutes a day. Moves you know well come back
          less often.
        </AppText>
        <Button title="Create a repertoire" icon={{ ios: 'plus', md: 'add' }} onPress={onCreate} block />
      </Card>
    );
  }
  const ready = due + fresh;
  return (
    <Card style={styles.drill}>
      <View style={styles.drillTop}>
        <View style={styles.flex}>
          <AppText variant="title2">Daily drill</AppText>
          <AppText variant="footnote" tone="secondary">
            {cards
              ? ready
                ? `${due ? `${due} due` : ''}${due && fresh ? ' · ' : ''}${fresh ? `${fresh} new` : ''}`
                : reviewedToday
                  ? `All caught up · ${pluralize(reviewedToday, 'move')} reviewed today`
                  : 'All caught up'
              : 'Add moves for your side to your repertoires to start drilling.'}
          </AppText>
        </View>
        {streak ? (
          <View style={[styles.streak, { backgroundColor: colors.accentSoft }]}>
            <Icon ios="flame.fill" md="local_fire_department" size={15} color={colors.warning} />
            <AppText variant="subhead" weight="700">
              {streak}
            </AppText>
          </View>
        ) : null}
      </View>
      <Button
        title={ready ? 'Start drill' : 'Practice anyway'}
        icon={{ ios: 'play.fill', md: 'play_arrow' }}
        variant={ready ? 'filled' : 'tinted'}
        onPress={onStart}
        disabled={!cards}
        block
      />
    </Card>
  );
}

function RepertoireRow({ rep }: { rep: RepertoireSummary }) {
  const subtitle = [
    rep.color === 'w' ? 'White' : 'Black',
    pluralize(rep.moves, 'move'),
    rep.due ? `${rep.due} due` : rep.newCards ? `${rep.newCards} new` : rep.cards ? 'up to date' : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ListRow
      title={rep.name}
      subtitle={subtitle}
      left={<ColorBadge color={rep.color} />}
      onPress={() => router.push({ pathname: '/repertoire/[id]', params: { id: rep.id } })}
      onLongPress={() => showRepertoireActions(rep)}
    />
  );
}

function ColorBadge({ color }: { color: 'w' | 'b' }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: color === 'w' ? '#F2F2F2' : '#2C2C2E', borderColor: colors.separator },
      ]}
    >
      <Icon ios="crown.fill" md="chess" size={15} color={color === 'w' ? '#2C2C2E' : '#F2F2F2'} />
    </View>
  );
}

function NewRepertoireForm({ onDone }: { onDone: (id: string | null) => void }) {
  const { colors } = useAppTheme();
  const [name, setName] = useState('');
  const [color, setColor] = useState<'w' | 'b'>('w');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const rep = await createRepertoire(name, color);
      refreshTrainer();
      onDone(rep.id);
    } catch (error) {
      showToast(errorMessage(error), 'error');
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <AppText variant="headline">New repertoire</AppText>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder={color === 'w' ? 'e.g. 1. e4 for White' : 'e.g. Sicilian for Black'}
        placeholderTextColor={colors.textTertiary}
        autoFocus
        maxLength={60}
        returnKeyType="done"
        onSubmitEditing={() => void create()}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceAlt }]}
        accessibilityLabel="Repertoire name"
      />
      <Segmented options={COLORS} value={color} onChange={setColor} />
      <View style={styles.formButtons}>
        <Button title="Cancel" variant="gray" onPress={() => onDone(null)} style={styles.flex} />
        <Button title="Create" onPress={() => void create()} loading={busy} style={styles.flex} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  drill: {
    gap: spacing.md,
  },
  drillTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  drillIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  input: {
    height: 44,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  formButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
