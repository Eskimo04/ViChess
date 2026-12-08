import { memo, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { ClassificationIcon } from '@/components/board/ClassificationBadge';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { moveNumberLabel } from '@/lib/analysis/navigator';
import type { GameMove } from '@/lib/chess';
import { CLASSIFICATION_LABELS, radius, spacing, useAppTheme } from '@/theme';
import { MoveClassification } from '@/types/chess';

export const MOVE_STRIP_HEIGHT = 44;

/** Classifications worth an icon in the move list (the rest stay plain). */
const NOTABLE: ReadonlySet<MoveClassification> = new Set([
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
]);

interface Props {
  moves: GameMove[];
  /** Ply of the selected move (position index); null inside a variation. */
  currentPly: number | null;
  /** Ply a variation branches from, shown with a softer highlight. */
  branchPly?: number | null;
  /** Classification of the move leading to each position index. */
  classifications?: (MoveClassification | undefined)[];
  onSelect: (ply: number) => void;
  emptyLabel?: string;
}

/** Horizontal list of moves that keeps the current move in view. */
export const MoveStrip = memo(function MoveStrip({
  moves,
  currentPly,
  branchPly,
  classifications,
  onSelect,
  emptyLabel = 'Make a move on the board',
}: Props) {
  const { colors } = useAppTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<number, number>());
  const [width, setWidth] = useState(0);
  const focusPly = currentPly ?? branchPly ?? 0;

  useEffect(() => {
    if (!width) return;
    if (focusPly <= 1) {
      scroll.current?.scrollTo({ x: 0, animated: true });
      return;
    }
    const x = offsets.current.get(focusPly);
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - width / 3), animated: true });
  }, [focusPly, width, moves.length]);

  if (!moves.length) {
    return (
      <View style={[styles.strip, styles.empty]}>
        <AppText variant="footnote" tone="tertiary">
          {emptyLabel}
        </AppText>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.content}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
    >
      {moves.map((move, index) => {
        const ply = index + 1;
        const selected = currentPly === ply;
        const branch = !selected && branchPly === ply;
        const classification = classifications?.[ply];
        const notable = classification && NOTABLE.has(classification) ? classification : undefined;
        const showNumber = move.color === 'w' || index === 0;
        return (
          <View
            key={ply}
            style={styles.item}
            onLayout={(event: LayoutChangeEvent) => offsets.current.set(ply, event.nativeEvent.layout.x)}
          >
            {showNumber ? (
              <AppText variant="footnote" tone="tertiary" style={styles.number}>
                {moveNumberLabel(move.before, move.color)}
              </AppText>
            ) : null}
            <Tap
              onPress={() => onSelect(ply)}
              accessibilityRole="button"
              accessibilityLabel={`${moveNumberLabel(move.before, move.color)} ${move.san}${
                notable ? `, ${CLASSIFICATION_LABELS[notable]}` : ''
              }`}
              accessibilityState={{ selected }}
              style={[
                styles.move,
                selected ? { backgroundColor: colors.accent } : null,
                branch ? { backgroundColor: colors.accentSoft } : null,
              ]}
            >
              {notable ? <ClassificationIcon classification={notable} size={14} /> : null}
              <AppText
                variant="subhead"
                weight={selected ? '700' : '600'}
                color={selected ? colors.accentText : colors.text}
              >
                {move.san}
              </AppText>
            </Tap>
          </View>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  strip: {
    height: MOVE_STRIP_HEIGHT,
    flexGrow: 0,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  number: {
    marginLeft: spacing.sm,
    marginRight: 2,
  },
  move: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 7,
    borderRadius: radius.sm,
  },
});
