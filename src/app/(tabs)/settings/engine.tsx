import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ListRow, ListSection, SwitchRow } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Stepper } from '@/components/ui/Stepper';
import { AppText } from '@/components/ui/Text';
import { useEngineState } from '@/hooks/useEngineState';
import { engine } from '@/lib/engine/engine';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

/** Hash sizes offered; 0 means automatic. */
const HASH_OPTIONS = [0, 16, 32, 64, 128, 256, 512];

export default function EngineSettingsScreen() {
  const settings = useSettings();
  const set = settings.set;
  const state = useEngineState();

  // Start the engine so its real limits (threads, memory) can be shown.
  useEffect(() => {
    engine.ensureReady().catch(() => undefined);
  }, []);

  const maxThreads = Math.max(1, state.maxThreads);
  const threadsValue = Math.min(settings.threads ?? 0, maxThreads);
  const hashIndex = Math.max(0, HASH_OPTIONS.indexOf(settings.hash ?? 0));

  return (
    <ScrollScreen>
      <EngineCard />

      <ListSection
        title="Analysis"
        footer="Deeper searches are stronger but take longer. Lines is how many candidate moves are shown."
      >
        <ListRow
          title="Depth"
          right={
            <Stepper
              value={settings.depth}
              min={10}
              max={30}
              onChange={(depth) => set({ depth })}
              accessibilityLabel="Analysis depth"
            />
          }
        />
        <ListRow
          title="Lines"
          right={
            <Stepper
              value={settings.multiPv}
              min={1}
              max={5}
              onChange={(multiPv) => set({ multiPv })}
              accessibilityLabel="Engine lines"
            />
          }
        />
        <ListRow
          title="Game review depth"
          right={
            <Stepper
              value={settings.reviewDepth}
              min={10}
              max={24}
              onChange={(reviewDepth) => set({ reviewDepth })}
              accessibilityLabel="Game review depth"
            />
          }
        />
      </ListSection>

      <ListSection
        title="Performance"
        footer={
          state.isNative
            ? 'Automatic leaves cores free for the rest of the phone and sizes the hash table to its memory.'
            : 'The web preview runs a single-threaded engine.'
        }
      >
        <ListRow
          title="Threads"
          right={
            <Stepper
              value={threadsValue}
              min={0}
              max={maxThreads}
              format={(value) => (value === 0 ? 'Auto' : String(value))}
              onChange={(value) => set({ threads: value === 0 ? undefined : value })}
              accessibilityLabel="Engine threads"
            />
          }
        />
        <ListRow
          title="Hash"
          right={
            <Stepper
              value={hashIndex}
              min={0}
              max={HASH_OPTIONS.length - 1}
              format={(index) => (HASH_OPTIONS[index] ? `${HASH_OPTIONS[index]} MB` : 'Auto')}
              onChange={(index) => set({ hash: HASH_OPTIONS[index] || undefined })}
              accessibilityLabel="Engine hash size"
            />
          }
        />
      </ListSection>

      <ListSection title="On the analysis board">
        <SwitchRow
          title="Evaluation bar"
          value={settings.showEvalBar}
          onValueChange={(showEvalBar) => set({ showEvalBar })}
        />
        <SwitchRow
          title="Engine lines"
          value={settings.showEngineLines}
          onValueChange={(showEngineLines) => set({ showEngineLines })}
        />
        <SwitchRow
          title="Best move arrow"
          value={settings.showBestMoveArrow}
          onValueChange={(showBestMoveArrow) => set({ showBestMoveArrow })}
        />
        <SwitchRow
          title="Move quality icons"
          subtitle="Brilliant, best, mistake… on the board"
          value={settings.showPlayerMoveIcon}
          onValueChange={(showPlayerMoveIcon) => set({ showPlayerMoveIcon })}
        />
      </ListSection>

      <ListSection
        title="Online"
        footer="When online, deep evaluations of known positions can come from the Lichess cloud. Turn this off to analyze fully offline."
      >
        <SwitchRow
          title="Use cloud evaluations"
          value={settings.useCloudEval}
          onValueChange={(useCloudEval) => set({ useCloudEval })}
        />
      </ListSection>
    </ScrollScreen>
  );
}

function EngineCard() {
  const { colors } = useAppTheme();
  const state = useEngineState();
  const name = state.idName ?? state.label;

  const status =
    state.status === 'ready'
      ? { label: 'Ready', color: colors.success }
      : state.status === 'starting' || state.status === 'idle'
        ? { label: 'Starting', color: colors.textSecondary }
        : state.status === 'unavailable'
          ? { label: 'Unavailable', color: colors.danger }
          : { label: 'Error', color: colors.danger };

  const memory = state.device?.physicalMemoryMB
    ? `${(state.device.physicalMemoryMB / 1024).toFixed(state.device.physicalMemoryMB >= 10240 ? 0 : 1)} GB`
    : undefined;

  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.engineIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon ios="cpu" md="memory" size={22} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <AppText variant="headline" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="footnote" tone="secondary">
            {state.isNative ? 'Built into the app · full strength' : 'WebAssembly preview'}
          </AppText>
        </View>
        <View style={[styles.status, { backgroundColor: `${status.color}22` }]}>
          {state.status === 'starting' ? <ActivityIndicator size="small" color={status.color} /> : null}
          <AppText variant="caption" color={status.color} weight="700">
            {status.label}
          </AppText>
        </View>
      </View>

      {state.status === 'ready' ? (
        <View style={styles.facts}>
          <Fact label="Threads" value={`${state.threads} of ${state.maxThreads}`} />
          <Fact label="Hash" value={`${state.hash} MB`} />
          {memory ? <Fact label="Memory" value={memory} /> : null}
          <Fact label="Network" value={state.isNative ? 'NNUE, offline' : 'Lite NNUE'} />
        </View>
      ) : null}

      {state.error && state.status !== 'ready' ? (
        <View style={styles.errorRow}>
          <AppText variant="footnote" tone="danger" style={styles.flex}>
            {state.error}
          </AppText>
          <Button
            title="Retry"
            variant="tinted"
            size="sm"
            onPress={() => engine.ensureReady().catch(() => undefined)}
          />
        </View>
      ) : null}
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.fact, { backgroundColor: colors.surfaceAlt }]}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <AppText variant="subhead" weight="600">
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  engineIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    height: 24,
    borderRadius: radius.pill,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  fact: {
    flexGrow: 1,
    minWidth: 90,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
