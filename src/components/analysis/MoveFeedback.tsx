import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClassificationIcon } from '@/components/board/ClassificationBadge';
import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/Text';
import type { GameMove } from '@/lib/chess';
import {
  CLASSIFICATION_COLORS,
  CLASSIFICATION_SENTENCES,
  radius,
  spacing,
  useAppTheme,
} from '@/theme';
import { MoveClassification } from '@/types/chess';

/** Classifications after which the engine's preferred move is worth showing. */
const SHOW_BEST: ReadonlySet<MoveClassification> = new Set([
  MoveClassification.Excellent,
  MoveClassification.Okay,
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
]);

interface Props {
  move: GameMove;
  classification?: MoveClassification;
  /** Evaluation after the move, e.g. "+0.45". */
  evalLabel?: string;
  /** Engine's choice in the position before the move (SAN). */
  bestSan?: string;
  opening?: string;
  onShowBest?: () => void;
}

/** "Nf3 is the best move" card under the board in a review. */
export const MoveFeedback = memo(function MoveFeedback({
  move,
  classification,
  evalLabel,
  bestSan,
  opening,
  onShowBest,
}: Props) {
  const { colors } = useAppTheme();
  const showBest = !!bestSan && !!classification && SHOW_BEST.has(classification) && bestSan !== move.san;
  const tint = classification ? CLASSIFICATION_COLORS[classification] : colors.textSecondary;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.top}>
        {classification ? <ClassificationIcon classification={classification} size={30} /> : null}
        <View style={styles.texts}>
          <AppText variant="headline" numberOfLines={2}>
            <AppText variant="headline" color={tint}>
              {move.san}
            </AppText>
            {classification ? ` is ${CLASSIFICATION_SENTENCES[classification]}` : ''}
          </AppText>
          {classification === MoveClassification.Opening && opening ? (
            <AppText variant="footnote" tone="secondary" numberOfLines={2}>
              {opening}
            </AppText>
          ) : null}
        </View>
        {evalLabel ? (
          <View style={[styles.eval, { backgroundColor: colors.surfaceAlt }]}>
            <AppText variant="caption" weight="800">
              {evalLabel}
            </AppText>
          </View>
        ) : null}
      </View>
      {showBest ? (
        <View style={[styles.best, { borderTopColor: colors.separator }]}>
          <ClassificationIcon classification={MoveClassification.Best} size={18} />
          <AppText variant="callout" style={styles.bestText} numberOfLines={1}>
            Best was <AppText variant="callout" weight="700">{bestSan}</AppText>
          </AppText>
          {onShowBest ? <Button title="Show" size="sm" variant="tinted" onPress={onShowBest} /> : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  eval: {
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  best: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bestText: {
    flex: 1,
  },
});
