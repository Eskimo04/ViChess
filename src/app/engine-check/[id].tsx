import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formatSanLine } from '@/components/analysis/EngineLines';
import { repertoireQuery } from '@/components/trainer/repertoireQuery';
import { showActionSheet } from '@/components/ui/ActionSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow, ListSection } from '@/components/ui/List';
import { Screen, ScrollScreen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { useEngineState } from '@/hooks/useEngineState';
import { uciToGameMoves } from '@/lib/analysis/line';
import { makeUciMove, moveNumberLabel } from '@/lib/analysis/navigator';
import { DEFAULT_POSITION, positionKey } from '@/lib/chess';
import type { Repertoire } from '@/lib/db/repertoires';
import { errorMessage, pluralize } from '@/lib/format';
import {
  checkMoves,
  type CheckHandle,
  type EngineCheckResult,
  type EngineVerdict,
} from '@/lib/trainer/engineCheck';
import { buildRepIndex, findPathTo, playUci, ROOT_KEY, type RepIndex, type RepMove } from '@/lib/trainer/repertoire';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

const VERDICT_LABELS: Record<EngineVerdict, string> = { bad: 'Bad', dubious: 'Dubious', good: 'Sound' };

export default function EngineCheckScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const query = useQuery(repertoireQuery(id));

  if (query.isPending) {
    return (
      <Screen style={styles.center}>
        <Stack.Screen options={{ title: 'Engine check' }} />
        <ActivityIndicator />
      </Screen>
    );
  }
  if (!query.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Engine check' }} />
        <EmptyState
          icon={{ ios: 'questionmark.folder', md: 'folder_off' }}
          title="Repertoire not found"
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }
  return <Checker repertoire={query.data.repertoire} moves={query.data.moves} />;
}

/** Plies from the start to each position of the repertoire. */
const positionDepths = (index: RepIndex): Map<string, number> => {
  const depths = new Map<string, number>([[ROOT_KEY, 0]]);
  const queue = [ROOT_KEY];
  while (queue.length) {
    const key = queue.shift()!;
    for (const move of index.get(key) ?? []) {
      const next = playUci(key, move.uci);
      if (!next) continue;
      const nextKey = positionKey(next.fen);
      if (depths.has(nextKey)) continue;
      depths.set(nextKey, (depths.get(key) ?? 0) + 1);
      queue.push(nextKey);
    }
  }
  return depths;
};

function Checker({ repertoire, moves }: { repertoire: Repertoire; moves: RepMove[] }) {
  const { colors } = useAppTheme();
  const depth = useSettings((s) => s.depth);
  const threshold = useSettings((s) => s.engineCheckThreshold);
  const useCloud = useSettings((s) => s.useCloudEval);
  const engineState = useEngineState();
  const index = useMemo(() => buildRepIndex(moves), [moves]);

  // The user's own choices, in the order they come up in games.
  const own = useMemo(() => {
    const depths = positionDepths(index);
    return moves
      .filter((move) => move.fen.split(' ')[1] === repertoire.color && depths.has(move.fen))
      .sort((a, b) => (depths.get(a.fen) ?? 0) - (depths.get(b.fen) ?? 0));
  }, [index, moves, repertoire.color]);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<EngineCheckResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSound, setShowSound] = useState(false);
  const handle = useRef<CheckHandle<EngineCheckResult[]> | null>(null);

  useEffect(() => () => handle.current?.cancel(), []);

  const engineAvailable = engineState.status !== 'unavailable' && engineState.status !== 'error';

  const start = () => {
    setResults([]);
    setError(null);
    setShowSound(false);
    setProgress({ done: 0, total: own.length });
    setRunning(true);
    const current = checkMoves(own, {
      depth,
      threshold,
      useCloud,
      onResult: (result) => setResults((list) => [...(list ?? []), result]),
      onProgress: (done, total) => setProgress({ done, total }),
    });
    handle.current = current;
    current.promise
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => {
        if (handle.current === current) {
          handle.current = null;
          setRunning(false);
        }
      });
  };

  const cancel = () => {
    handle.current?.cancel();
    handle.current = null;
    setRunning(false);
  };

  const byVerdict = (verdict: EngineVerdict) =>
    (results ?? []).filter((result) => result.verdict === verdict).sort((a, b) => b.loss - a.loss);
  const bad = byVerdict('bad');
  const dubious = byVerdict('dubious');
  const sound = byVerdict('good');
  const fraction = progress.total ? progress.done / progress.total : 0;
  const finished = !!results && !running && progress.done === progress.total && progress.total > 0;

  const openResult = (result: EngineCheckResult) =>
    showActionSheet({
      title: result.san,
      options: [
        { key: 'show', label: 'Show in repertoire', icon: { ios: 'book', md: 'menu_book' } },
        { key: 'analyze', label: 'Analyze position', icon: { ios: 'cpu', md: 'memory' } },
      ],
      onSelect: (key) => {
        if (key === 'show') router.push({ pathname: '/repertoire/[id]', params: { id: repertoire.id, fen: result.fen } });
        if (key === 'analyze') {
          const path = findPathTo(index, result.fen) ?? [];
          const line = uciToGameMoves(DEFAULT_POSITION, path);
          router.push({ pathname: '/analysis', params: { fen: line[line.length - 1]?.after ?? DEFAULT_POSITION } });
        }
      },
    });

  const renderRow = (result: EngineCheckResult) => (
    <ResultRow key={`${result.fen}|${result.uci}`} result={result} index={index} onPress={() => openResult(result)} />
  );

  return (
    <ScrollScreen>
      <Stack.Screen options={{ title: 'Engine check' }} />
      <Card style={styles.intro}>
        <AppText variant="title2">{repertoire.name}</AppText>
        <AppText variant="callout" tone="secondary">
          {own.length
            ? `Stockfish checks your ${pluralize(own.length, 'move')} at depth ${depth} and flags those that give away more than ${threshold}% winning chances.`
            : 'Add moves for your side to this repertoire first.'}
        </AppText>
        {!engineAvailable ? (
          <AppText variant="footnote" tone="danger">
            {engineState.error ?? 'The engine is not available on this device.'}
          </AppText>
        ) : null}
        {running ? (
          <View style={styles.progress}>
            <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
              <View style={[styles.fill, { flex: fraction, backgroundColor: colors.accent }]} />
              <View style={{ flex: 1 - fraction }} />
            </View>
            <AppText variant="footnote" tone="secondary">
              {`Checked ${progress.done} of ${progress.total}`}
            </AppText>
            <Button title="Stop" variant="gray" onPress={cancel} block />
          </View>
        ) : (
          <Button
            title={results ? 'Check again' : 'Start check'}
            icon={{ ios: 'cpu', md: 'memory' }}
            onPress={start}
            disabled={!own.length || !engineAvailable}
            block
          />
        )}
        {error ? (
          <AppText variant="footnote" tone="danger">
            {error}
          </AppText>
        ) : null}
      </Card>

      {finished && !bad.length && !dubious.length ? (
        <Card style={styles.allGood}>
          <AppText variant="headline" tone="success">
            No problems found
          </AppText>
          <AppText variant="footnote" tone="secondary">
            Every move holds up at this depth.
          </AppText>
        </Card>
      ) : null}

      {bad.length ? (
        <ListSection title={`Bad · ${bad.length}`} footer="These moves lose a lot. Open one to replace it in the builder.">
          {bad.map(renderRow)}
        </ListSection>
      ) : null}
      {dubious.length ? <ListSection title={`Dubious · ${dubious.length}`}>{dubious.map(renderRow)}</ListSection> : null}
      {sound.length ? (
        <ListSection
          title={`Sound · ${sound.length}`}
          action={
            <Button
              title={showSound ? 'Hide' : 'Show'}
              variant="plain"
              size="sm"
              onPress={() => setShowSound((value) => !value)}
            />
          }
        >
          {showSound ? (
            sound.map(renderRow)
          ) : (
            <ListRow title={`${pluralize(sound.length, 'move')} within ${threshold}% of the engine's choice`} />
          )}
        </ListSection>
      ) : null}
    </ScrollScreen>
  );
}

function ResultRow({
  result,
  index,
  onPress,
}: {
  result: EngineCheckResult;
  index: RepIndex;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const { title, context } = useMemo(() => {
    const path = uciToGameMoves(DEFAULT_POSITION, findPathTo(index, result.fen) ?? []);
    const before = path[path.length - 1]?.after ?? DEFAULT_POSITION;
    const move = makeUciMove(before, result.uci);
    return {
      title: move ? `${moveNumberLabel(move.before, move.color)} ${move.san}` : result.san,
      context: path.length ? formatSanLine(DEFAULT_POSITION, path.map((item) => item.san)) : 'Starting position',
    };
  }, [index, result.fen, result.uci, result.san]);
  const tint = result.verdict === 'bad' ? colors.danger : result.verdict === 'dubious' ? colors.warning : colors.success;
  const subtitle = [
    result.best ? `Engine prefers ${result.best.san} (${result.best.evalLabel})` : 'Engine agrees',
    `after your move: ${result.evalLabel}`,
  ].join(' · ');
  return (
    <ListRow
      title={title}
      subtitle={`${context}\n${subtitle}`}
      subtitleLines={3}
      onPress={onPress}
      right={
        <View style={[styles.verdict, { backgroundColor: `${tint}22` }]}>
          <AppText variant="caption" weight="700" color={tint}>
            {result.loss >= 1 ? `−${Math.round(result.loss)}%` : VERDICT_LABELS[result.verdict]}
          </AppText>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: {
    gap: spacing.md,
  },
  progress: {
    gap: spacing.sm,
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  fill: {
    borderRadius: 3,
  },
  allGood: {
    gap: spacing.xs,
  },
  verdict: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
});
