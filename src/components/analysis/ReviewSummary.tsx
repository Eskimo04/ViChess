import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClassificationIcon } from '@/components/board/ClassificationBadge';
import { AppText } from '@/components/ui/Text';
import { countClassifications, SUMMARY_CLASSIFICATIONS } from '@/lib/analysis/summary';
import { formatAccuracy } from '@/lib/format';
import { CLASSIFICATION_COLORS, CLASSIFICATION_LABELS, radius, spacing, useAppTheme } from '@/theme';
import type { GameEval } from '@/types/chess';

interface Props {
  gameEval: GameEval;
  /** Color of the player who made each move. */
  movers: ('w' | 'b')[];
  white: string;
  black: string;
}

/** Accuracy, estimated rating and move counts of both players. */
export const ReviewSummary = memo(function ReviewSummary({ gameEval, movers, white, black }: Props) {
  const { colors } = useAppTheme();
  const counts = useMemo(() => countClassifications(gameEval.positions, movers), [gameEval, movers]);
  const elo = gameEval.estimatedElo;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.players}>
        <PlayerColumn name={white} color="w" accuracy={gameEval.accuracy.white} elo={elo?.white} />
        <View style={[styles.divider, { backgroundColor: colors.separator }]} />
        <PlayerColumn name={black} color="b" accuracy={gameEval.accuracy.black} elo={elo?.black} />
      </View>
      <View style={[styles.table, { borderTopColor: colors.separator }]}>
        {SUMMARY_CLASSIFICATIONS.map((classification) => {
          const w = counts.w[classification];
          const b = counts.b[classification];
          const tint = CLASSIFICATION_COLORS[classification];
          return (
            <View
              key={classification}
              style={styles.row}
              accessible
              accessibilityLabel={`${CLASSIFICATION_LABELS[classification]}: White ${w}, Black ${b}`}
            >
              <AppText variant="subhead" weight="700" color={w ? tint : colors.textTertiary} style={styles.count}>
                {w}
              </AppText>
              <View style={styles.label}>
                <ClassificationIcon classification={classification} size={18} />
                <AppText variant="subhead" weight="600">
                  {CLASSIFICATION_LABELS[classification]}
                </AppText>
              </View>
              <AppText variant="subhead" weight="700" color={b ? tint : colors.textTertiary} style={styles.count}>
                {b}
              </AppText>
            </View>
          );
        })}
      </View>
      <AppText variant="caption" tone="tertiary" align="center">
        {gameEval.settings.engine} · depth {gameEval.settings.depth}
      </AppText>
    </View>
  );
});

function PlayerColumn({
  name,
  color,
  accuracy,
  elo,
}: {
  name: string;
  color: 'w' | 'b';
  accuracy: number;
  elo?: number;
}) {
  const { colors } = useAppTheme();
  const value = formatAccuracy(accuracy);
  return (
    <View style={styles.player}>
      <AppText variant="footnote" tone="secondary" numberOfLines={1}>
        {name}
      </AppText>
      <View
        style={[
          styles.accuracy,
          { backgroundColor: color === 'w' ? '#F2F2F2' : '#3A3A3C', borderColor: colors.separator },
        ]}
      >
        <AppText variant="title2" color={color === 'w' ? '#1C1C1E' : '#F2F2F2'}>
          {value ?? '–'}
        </AppText>
      </View>
      <AppText variant="caption" tone="secondary">
        Accuracy
      </AppText>
      {elo ? (
        <AppText variant="footnote" weight="600">
          Played like {Math.round(elo)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  players: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
  },
  player: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
  },
  accuracy: {
    minWidth: 76,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  table: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  count: {
    width: 48,
    textAlign: 'center',
  },
  label: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
