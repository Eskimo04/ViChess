import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatSanLine } from '@/components/analysis/EngineLines';
import { computeBoardLayout, useMeasuredBox } from '@/components/analysis/layout';
import { Board, type BoardArrow, type BoardMove } from '@/components/board/Board';
import { refreshTrainer } from '@/components/trainer/repertoireActions';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { uciToGameMoves } from '@/lib/analysis/line';
import { makeMove, moveNumberLabel } from '@/lib/analysis/navigator';
import { DEFAULT_POSITION, type GameMove } from '@/lib/chess';
import {
  getDrillQueue,
  getRepMoves,
  gradeCard,
  listRepertoires,
  type DrillCard,
  type RepertoireSummary,
} from '@/lib/db/repertoires';
import { moveFeedback } from '@/lib/feedback';
import { errorMessage, pluralize } from '@/lib/format';
import { getLastOpeningName } from '@/lib/openings';
import { buildRepIndex, findPathTo, trainablePositions, type RepIndex } from '@/lib/trainer/repertoire';
import type { Grade } from '@/lib/trainer/srs';
import { useSettings } from '@/state/settings';
import { radius, spacing, useAppTheme } from '@/theme';

const PRACTICE_SIZE = 20;
const INTRO_MS = 450;
const AUTO_NEXT_MS = 850;
const WRONG_TINT = 'rgba(223, 83, 83, 0.55)';
const RIGHT_TINT = 'rgba(34, 172, 56, 0.5)';

interface SessionCard {
  repertoireId: string;
  /** Position key where the user has to move. */
  fen: string;
  /** Spaced-repetition state (review mode only). */
  card?: DrillCard;
  /** Never reviewed: the answer is shown first. */
  isNew: boolean;
  /** Seen earlier in this session; asked again from memory. */
  again?: boolean;
}

interface SessionData {
  repertoires: Record<string, RepertoireSummary>;
  indexes: Record<string, RepIndex>;
  cards: SessionCard[];
  /** Positions available for practice (to offer it when nothing is due). */
  practiceable: number;
}

const shuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export default function DrillScreen() {
  const params = useLocalSearchParams<{ repId?: string; mode?: string }>();
  const repId = typeof params.repId === 'string' && params.repId ? params.repId : undefined;
  const practice = params.mode === 'practice';
  const newPerDay = useSettings((s) => s.newCardsPerDay);
  const title = practice ? 'Practice' : 'Drill';

  const query = useQuery({
    queryKey: ['drill-session', repId ?? 'all', practice ? 'practice' : 'review'],
    queryFn: async (): Promise<SessionData> => {
      const reps = (await listRepertoires()).filter((rep) => !repId || rep.id === repId);
      const entries = await Promise.all(reps.map(async (rep) => [rep.id, await getRepMoves(rep.id)] as const));
      const indexes: Record<string, RepIndex> = {};
      for (const [id, moves] of entries) indexes[id] = buildRepIndex(moves);
      const positions = reps.flatMap((rep) =>
        trainablePositions(indexes[rep.id], rep.color).map((fen) => ({ repertoireId: rep.id, fen, isNew: false })),
      );
      const cards: SessionCard[] = practice
        ? shuffle(positions).slice(0, PRACTICE_SIZE)
        : (await getDrillQueue(reps.map((rep) => rep.id), newPerDay)).map((card) => ({
            repertoireId: card.repertoireId,
            fen: card.fen,
            card,
            isNew: card.reps === 0 && !card.lastReviewedAt,
          }));
      return {
        repertoires: Object.fromEntries(reps.map((rep) => [rep.id, rep])),
        indexes,
        // Cards whose position can no longer be reached are skipped.
        cards: cards.filter((card) => indexes[card.repertoireId] && findPathTo(indexes[card.repertoireId], card.fen)),
        practiceable: positions.length,
      };
    },
    // One session = one snapshot: never refetched while drilling.
    staleTime: Infinity,
    gcTime: 0,
  });

  if (query.isPending) {
    return (
      <Screen style={styles.center}>
        <Stack.Screen options={{ title }} />
        <ActivityIndicator />
      </Screen>
    );
  }
  if (query.error || !query.data) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <EmptyState
          icon={{ ios: 'exclamationmark.triangle', md: 'warning' }}
          title="The drill could not start"
          message={errorMessage(query.error)}
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      </Screen>
    );
  }
  if (!query.data.cards.length) {
    const canPractice = !practice && query.data.practiceable > 0;
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <EmptyState
          icon={{ ios: 'checkmark.seal.fill', md: 'verified' }}
          title={canPractice ? 'All caught up' : 'Nothing to drill yet'}
          message={
            canPractice
              ? 'No position is due right now. Come back later, or practice your lines without affecting the schedule.'
              : 'Add moves for your side to a repertoire first.'
          }
          actionLabel={canPractice ? 'Practice anyway' : 'Go back'}
          onAction={() =>
            canPractice
              ? router.replace({ pathname: '/drill', params: { mode: 'practice', ...(repId ? { repId } : {}) } })
              : router.back()
          }
        />
      </Screen>
    );
  }
  return <DrillSession data={query.data} practice={practice} repId={repId} />;
}

function DrillSession({ data, practice, repId }: { data: SessionData; practice: boolean; repId?: string }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { box, onLayout } = useMeasuredBox();
  const [queue, setQueue] = useState(data.cards);
  /** Index in the queue; also identifies the current step. */
  const [step, setStep] = useState(0);
  const [introStep, setIntroStep] = useState(-1);
  const [mistakes, setMistakes] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [solved, setSolved] = useState<GameMove | null>(null);
  const [wrong, setWrong] = useState<BoardMove | null>(null);
  const [stats, setStats] = useState({ done: 0, firstTry: 0 });

  const finished = step >= queue.length;
  const current = finished ? null : queue[step];
  const rep = current ? data.repertoires[current.repertoireId] : null;
  const index = current ? data.indexes[current.repertoireId] : null;

  const pathMoves = useMemo(() => {
    if (!current || !index) return [];
    return uciToGameMoves(DEFAULT_POSITION, findPathTo(index, current.fen) ?? []);
  }, [current, index]);

  const last = pathMoves[pathMoves.length - 1];
  const targetFen = last?.after ?? DEFAULT_POSITION;
  const introFen = last?.before ?? DEFAULT_POSITION;
  const introDone = introStep === step;
  const answers = current && index ? (index.get(current.fen) ?? []) : [];
  const showAnswer = revealed || (!!current?.isNew && !current.again && !practice);
  const solvedAnswer = solved ? answers.find((answer) => answer.uci === solved.uci) : undefined;
  const opening = getLastOpeningName([DEFAULT_POSITION, ...pathMoves.map((move) => move.after)]);

  // The opponent's last move is played on the board to set the scene.
  useEffect(() => {
    if (finished) return;
    const timer = setTimeout(() => setIntroStep(step), pathMoves.length ? INTRO_MS : 0);
    return () => clearTimeout(timer);
  }, [step, finished, pathMoves.length]);

  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(null), 700);
    return () => clearTimeout(timer);
  }, [wrong]);

  const advance = () => {
    setMistakes(0);
    setRevealed(false);
    setSolved(null);
    setWrong(null);
    setStep((value) => value + 1);
  };

  // Clean answers move on by themselves; anything worth reading waits for "Continue".
  const autoNext = !!solved && !mistakes && !revealed && !solvedAnswer?.comment && !(current?.isNew && !current.again);
  useEffect(() => {
    if (!autoNext) return;
    const timer = setTimeout(() => {
      setSolved(null);
      setStep((value) => value + 1);
    }, AUTO_NEXT_MS);
    return () => clearTimeout(timer);
  }, [autoNext]);

  useEffect(() => {
    if (finished) refreshTrainer();
  }, [finished]);

  const grade = async (card: SessionCard, value: Grade, uci: string) => {
    if (!card.card) return;
    try {
      const next = await gradeCard(card.card, value, uci);
      refreshTrainer(card.repertoireId);
      // Forgotten moves come back at the end of the session.
      if (value === 'again') {
        setQueue((items) => [...items, { ...card, card: { ...card.card!, ...next }, again: true }]);
      }
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const onMove = (boardMove: BoardMove) => {
    if (!current || solved || !introDone) return;
    const move = makeMove(targetFen, boardMove);
    if (!move) return;
    if (!answers.some((answer) => answer.uci === move.uci)) {
      moveFeedback(null, true);
      setWrong(boardMove);
      setMistakes((value) => value + 1);
      return;
    }
    moveFeedback(move);
    setSolved(move);
    const firstTry = !mistakes && !revealed;
    if (current.isNew && !current.again && !practice) {
      // Shown with its answer: asked again from memory at the end.
      setQueue((items) => [...items, { ...current, again: true }]);
      return;
    }
    setStats((value) => ({ done: value.done + 1, firstTry: value.firstTry + (firstTry ? 1 : 0) }));
    if (!practice) void grade(current, revealed ? 'again' : mistakes ? 'hard' : 'good', move.uci);
  };

  if (finished) {
    const accuracy = stats.done ? Math.round((stats.firstTry / stats.done) * 100) : 0;
    return (
      <Screen>
        <Stack.Screen options={{ title: practice ? 'Practice' : 'Drill' }} />
        <ScrollView contentContainerStyle={styles.summary}>
          <View style={[styles.summaryIcon, { backgroundColor: colors.accentSoft }]}>
            <Icon ios="checkmark.seal.fill" md="verified" size={34} color={colors.accent} />
          </View>
          <AppText variant="title" align="center">
            {practice ? 'Practice complete' : 'Drill complete'}
          </AppText>
          <AppText variant="callout" tone="secondary" align="center">
            {`${pluralize(stats.done, 'position')} · ${accuracy}% right on the first try`}
          </AppText>
          <View style={styles.summaryButtons}>
            <Button title="Done" onPress={() => router.back()} block />
            <Button
              title="Practice more"
              variant="tinted"
              onPress={() =>
                router.replace({ pathname: '/drill', params: { mode: 'practice', ...(repId ? { repId } : {}) } })
              }
              block
            />
          </View>
        </ScrollView>
      </Screen>
    );
  }

  if (!current || !rep) return null;

  // ---- prompt ------------------------------------------------------------------------------

  const yourMove = rep.color === 'w' ? 'White' : 'Black';
  let headline: string;
  let detail: string | undefined;
  let tone: 'primary' | 'success' | 'danger' | 'accent' = 'primary';
  if (solved) {
    tone = 'success';
    headline = mistakes || revealed ? `${solved.san} — got it` : `Correct: ${solved.san}`;
    const others = answers.filter((answer) => answer.uci !== solved.uci).map((answer) => answer.san);
    detail = [solvedAnswer?.comment, others.length ? `Also in your repertoire: ${others.join(', ')}` : undefined]
      .filter(Boolean)
      .join('\n');
    if (current.isNew && !current.again && !practice) detail = [detail, 'It comes back at the end of this drill.'].filter(Boolean).join('\n');
  } else if (wrong) {
    tone = 'danger';
    headline = 'Not your repertoire move';
    detail = 'Try again.';
  } else if (!introDone) {
    headline = last ? `${last.color === 'w' ? 'White' : 'Black'} plays…` : 'Get ready';
  } else if (showAnswer) {
    tone = 'accent';
    headline = current.isNew && !revealed ? 'New move to learn' : 'Play the arrow';
    detail =
      answers.length > 1
        ? `Your repertoire has ${answers.map((answer) => answer.san).join(' or ')} here.`
        : `Your move here is ${answers[0]?.san}.`;
  } else {
    headline = last ? `${moveNumberLabel(last.before, last.color)} ${last.san}. Your move.` : `Your first move as ${yourMove}.`;
    detail = mistakes ? `${pluralize(mistakes, 'wrong try', 'wrong tries')}` : undefined;
  }

  const arrows: BoardArrow[] =
    showAnswer && introDone && !solved
      ? answers.map((answer) => ({
          from: answer.uci.slice(0, 2),
          to: answer.uci.slice(2, 4),
          color: colors.accent,
          opacity: 0.8,
        }))
      : [];
  const tints: Partial<Record<string, string>> = {};
  if (wrong) {
    tints[wrong.from] = WRONG_TINT;
    tints[wrong.to] = WRONG_TINT;
  }
  if (solved) tints[solved.to] = RIGHT_TINT;

  const boardFen = solved ? solved.after : introDone ? targetFen : introFen;
  const lastMove = solved ?? (introDone ? last : pathMoves[pathMoves.length - 2]) ?? null;
  const layout = box ? computeBoardLayout(box, { reservedHeight: 0, minPanelHeight: 190 }) : null;
  const progress = Math.min(1, step / queue.length);

  const panel = (
    <View style={styles.panelContent}>
      <View style={[styles.prompt, { backgroundColor: colors.surface }]}>
        <AppText variant="caption" tone="tertiary" numberOfLines={1}>
          {`${rep.name}${opening ? ` · ${opening}` : ''}`}
        </AppText>
        <AppText variant="headline" tone={tone}>
          {headline}
        </AppText>
        {detail ? (
          <AppText variant="footnote" tone="secondary">
            {detail}
          </AppText>
        ) : null}
        {pathMoves.length ? (
          <AppText variant="caption" tone="tertiary" numberOfLines={2} ellipsizeMode="head">
            {formatSanLine(DEFAULT_POSITION, pathMoves.map((move) => move.san))}
          </AppText>
        ) : null}
      </View>
      <View style={styles.actions}>
        {solved ? (
          <Button title="Continue" icon={{ ios: 'arrow.right', md: 'arrow_forward' }} onPress={advance} block />
        ) : (
          <Button
            title="Show answer"
            variant="gray"
            icon={{ ios: 'lightbulb', md: 'lightbulb' }}
            disabled={showAnswer || !introDone}
            onPress={() => setRevealed(true)}
            block
          />
        )}
      </View>
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: practice ? 'Practice' : 'Drill' }} />
      <View style={styles.progressRow}>
        <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
          <View style={[styles.fill, { backgroundColor: colors.accent, flex: progress }]} />
          <View style={{ flex: 1 - progress }} />
        </View>
        <AppText variant="caption" tone="secondary">
          {`${step + 1} / ${queue.length}`}
        </AppText>
      </View>
      <View style={styles.flex} onLayout={onLayout}>
        {layout ? (
          <View style={layout.wide ? styles.wide : styles.narrow}>
            <View style={styles.boardColumn}>
              <Board
                fen={boardFen}
                size={layout.boardSize}
                orientation={rep.color}
                interactive={introDone && !solved}
                playerColor={rep.color}
                onMove={onMove}
                lastMove={lastMove}
                arrows={arrows}
                squareTints={tints}
              />
            </View>
            <ScrollView
              style={layout.wide ? { width: layout.panelWidth } : styles.flex}
              contentContainerStyle={{ paddingBottom: insets.bottom + spacing.md }}
            >
              {panel}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  fill: {
    borderRadius: 3,
  },
  narrow: {
    flex: 1,
  },
  wide: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
  },
  boardColumn: {
    alignItems: 'center',
  },
  panelContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  prompt: {
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  actions: {
    gap: spacing.sm,
  },
  summary: {
    alignItems: 'center',
    padding: spacing.xl,
    paddingTop: spacing.xxxl,
    gap: spacing.sm,
  },
  summaryIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  summaryButtons: {
    alignSelf: 'stretch',
    maxWidth: 420,
    width: '100%',
    marginTop: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },
});
