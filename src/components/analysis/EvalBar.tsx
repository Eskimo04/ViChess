import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { getEvaluationBarValue } from '@/lib/chess';
import type { PositionEval } from '@/types/chess';

export const EVAL_BAR_WIDTH = 16;

const WHITE = '#F2F2F2';
const BLACK = '#3A3A3C';

interface Props {
  positionEval: PositionEval | null | undefined;
  /** Side at the bottom of the board. */
  orientation: 'w' | 'b';
  height: number;
  width?: number;
}

/** Vertical evaluation bar beside the board: White's share grows from White's side. */
export const EvalBar = memo(function EvalBar({ positionEval, orientation, height, width = EVAL_BAR_WIDTH }: Props) {
  const value = positionEval?.lines.length ? getEvaluationBarValue(positionEval) : null;
  const whiteShare = value ? Math.min(98, Math.max(2, value.whiteBarPercentage)) : 50;
  const whiteHeight = (height * whiteShare) / 100;
  const whiteAhead = whiteShare >= 50;

  const fillStyle = useAnimatedStyle(() => {
    'worklet';
    return { height: withTiming(whiteHeight, { duration: 320, easing: Easing.out(Easing.cubic) }) };
  });

  // The label sits at the end of the side that is ahead.
  const labelAtBottom = whiteAhead === (orientation === 'w');
  const label = value?.label ?? '';

  return (
    <View
      style={[styles.bar, { width, height, backgroundColor: BLACK }]}
      accessibilityRole="progressbar"
      accessibilityLabel={value ? `Evaluation ${whiteAhead ? 'White' : 'Black'} ${label}` : 'Evaluation'}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(whiteShare) }}
    >
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: WHITE },
          orientation === 'w' ? styles.fromBottom : styles.fromTop,
          fillStyle,
        ]}
      />
      <View style={styles.middle} />
      {label ? (
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.label,
            labelAtBottom ? styles.labelBottom : styles.labelTop,
            { color: whiteAhead ? '#1C1C1E' : '#F2F2F2' },
          ]}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  fromBottom: {
    bottom: 0,
  },
  fromTop: {
    top: 0,
  },
  middle: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    backgroundColor: 'rgba(128,128,128,0.55)',
  },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  labelBottom: {
    bottom: 3,
  },
  labelTop: {
    top: 3,
  },
});
