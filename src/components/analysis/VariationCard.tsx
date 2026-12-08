import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { moveNumberLabel, type Variation } from '@/lib/analysis/navigator';
import { radius, spacing, useAppTheme } from '@/theme';

interface Props {
  variation: Variation;
  /** Variation moves played (0 = at its start). */
  varPly: number;
  onSelect: (varPly: number) => void;
  onExit: () => void;
  exitLabel?: string;
  /** Analysis board: turn the variation into the main line. */
  onPromote?: () => void;
}

/** The side line being explored, with a way back to the game. */
export function VariationCard({ variation, varPly, onSelect, onExit, exitLabel = 'Back to game', onPromote }: Props) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.accentSoft }]}>
      <AppText variant="footnote" tone="secondary" weight="600">
        Exploring a variation
      </AppText>
      <View style={styles.moves}>
        {variation.moves.map((move, index) => {
          const selected = varPly === index + 1;
          const showNumber = index === 0 || move.color === 'w';
          return (
            <View key={`${index}${move.uci}`} style={styles.item}>
              {showNumber ? (
                <AppText variant="footnote" tone="tertiary">
                  {moveNumberLabel(move.before, move.color)}
                </AppText>
              ) : null}
              <Tap
                onPress={() => onSelect(index + 1)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.move, selected ? { backgroundColor: colors.accent } : null]}
              >
                <AppText variant="subhead" weight="600" color={selected ? colors.accentText : colors.text}>
                  {move.san}
                </AppText>
              </Tap>
            </View>
          );
        })}
      </View>
      <View style={styles.actions}>
        <Button
          title={exitLabel}
          icon={{ ios: 'arrow.uturn.backward', md: 'undo' }}
          variant="tinted"
          size="sm"
          onPress={onExit}
        />
        {onPromote ? <Button title="Make main line" variant="gray" size="sm" onPress={onPromote} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  moves: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginRight: 2,
  },
  move: {
    paddingHorizontal: 6,
    height: 28,
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
