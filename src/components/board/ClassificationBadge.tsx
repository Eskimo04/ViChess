import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { CLASSIFICATION_COLORS } from '@/theme';
import { MoveClassification } from '@/types/chess';
import { squareToPoint, type Orientation } from './geometry';

type Glyph = { text: string } | IconName;

const GLYPHS: Record<MoveClassification, Glyph> = {
  [MoveClassification.Splendid]: { text: '!!' },
  [MoveClassification.Perfect]: { text: '!' },
  [MoveClassification.Best]: { ios: 'star.fill', md: 'star' },
  [MoveClassification.Excellent]: { ios: 'hand.thumbsup.fill', md: 'thumb_up' },
  [MoveClassification.Okay]: { ios: 'checkmark', md: 'check' },
  [MoveClassification.Opening]: { ios: 'book.fill', md: 'menu_book' },
  [MoveClassification.Forced]: { ios: 'arrow.right', md: 'arrow_forward' },
  [MoveClassification.Inaccuracy]: { text: '?!' },
  [MoveClassification.Mistake]: { text: '?' },
  [MoveClassification.Blunder]: { text: '??' },
};

interface IconProps {
  classification: MoveClassification;
  size?: number;
  /** White ring around the circle, for use on top of the board. */
  ring?: boolean;
}

/** Colored circle with the classification's glyph. */
export const ClassificationIcon = memo(function ClassificationIcon({
  classification,
  size = 20,
  ring = false,
}: IconProps) {
  const glyph = GLYPHS[classification];
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: CLASSIFICATION_COLORS[classification],
          borderWidth: ring ? Math.max(1, Math.round(size * 0.07)) : 0,
        },
      ]}
    >
      {'text' in glyph ? (
        <Text
          allowFontScaling={false}
          style={[styles.text, { fontSize: Math.round(size * (glyph.text.length > 1 ? 0.48 : 0.6)) }]}
        >
          {glyph.text}
        </Text>
      ) : (
        <Icon ios={glyph.ios} md={glyph.md} size={Math.round(size * 0.58)} color="#FFFFFF" weight="bold" />
      )}
    </View>
  );
});

interface BadgeProps {
  square: string;
  classification: MoveClassification;
  orientation: Orientation;
  squareSize: number;
}

/** Classification icon pinned to the top-right corner of a square. */
export const BoardBadge = memo(function BoardBadge({
  square,
  classification,
  orientation,
  squareSize,
}: BadgeProps) {
  const size = Math.max(16, Math.round(squareSize * 0.44));
  const point = squareToPoint(square, orientation, squareSize);
  const boardSize = squareSize * 8;
  const left = Math.min(point.x + squareSize - size * 0.72, boardSize - size);
  const top = Math.max(point.y - size * 0.28, 0);
  return (
    <Animated.View
      entering={ZoomIn.duration(160)}
      pointerEvents="none"
      style={[styles.badge, { left, top, borderRadius: size / 2 }]}
    >
      <ClassificationIcon classification={classification} size={size} ring />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: '#FFFFFF',
  },
  text: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: -0.5,
    includeFontPadding: false,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    boxShadow: '0 1px 3px rgba(0,0,0,0.35)',
  },
});
